import axios, {InternalAxiosRequestConfig} from "axios";
import {DefaultApi} from "./generates/parameters";

const request = async (send: (api: DefaultApi) => Promise<unknown>) => {
  const requests: InternalAxiosRequestConfig[] = [];
  const instance = axios.create({
    adapter: async (config) => {
      requests.push(config);
      return {data: {}, status: 200, statusText: "OK", headers: {}, config};
    }
  });
  await send(new DefaultApi({axios: instance, security: {key: "secret"}}));
  return {url: axios.getUri(requests[0]), headers: requests[0]!.headers};
};
const contentType = {"Content-Type": "application/json"} as const;
const server = {name: "HttpLocalhostBasePath", values: {"base-path": "v2/beta"}} as const;

test("names that are not identifiers", async () => {
  const {url, headers} = await request((api) =>
    api.getFile("1", "readme", {"filter[name]": "x"}, {"session-id": "abc"}, {...contentType, "X-Trace-Id": "trace"}, server));

  expect(url).toBe("http://localhost/v2/beta/items/1/files/readme?filter%5Bname%5D=x&api-key=secret");
  expect(headers["X-Trace-Id"]).toBe("trace");
  expect(headers.Cookie).toBe("session-id=abc;");
});

test("path parameters are encoded", async () => {
  const file = await request((api) => api.getFile("a/b?c=1", "$&{path} #é", {}, {}, contentType, server));
  expect(file.url).toBe("http://localhost/v2/beta/items/a%2Fb%3Fc%3D1/files/%24%26%7Bpath%7D%20%23%C3%A9?api-key=secret");

  const colors = await request((api) => api.getColors(["light blue", "a,b"], "x/y", ["1", "2;3"], contentType, server));
  expect(colors.url).toBe("http://localhost/v2/beta/colors/light%20blue,a%2Cb/.x%2Fy/;matrix=1;matrix=2%3B3");
});

test("array queries", async () => {
  const {url, headers} = await request((api) =>
    api.search(
      {ids: [1, 2], "tags[]": ["x&y", "z"], joined: ["a", "b"], piped: ["c", "d"], range: {from: 3, to: 4}, text: "hi"},
      {colors: ["red", "blue"]}, contentType, server));

  const search = new URL(url).searchParams;
  expect([...search]).toEqual([
    ["ids", "1"], ["ids", "2"], ["tags[]", "x&y"], ["tags[]", "z"],
    ["joined", "a,b"], ["piped", "c|d"], ["from", "3"], ["to", "4"], ["text", "hi"],
  ]);
  expect(headers.Cookie).toBe("colors=red,blue;");
  expect((await request((api) => api.search({ids: []}, {}, contentType, server))).url).toBe("http://localhost/v2/beta/search");
});
