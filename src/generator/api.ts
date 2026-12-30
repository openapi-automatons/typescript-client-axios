import {AffectPath, Api, Path, Schema, Security, Server} from "@automatons/parser";
import {OptionalKind, ParameterDeclarationStructure, Scope} from "ts-morph";
import {parameterNames, propertyAccess, propertyKey} from "./names";
import {render} from "./render";
import {schemaToType} from "./schema";
import {docs} from "./comment";
import {extractApiMeta, extractHeaders, isArrayQuery, isExploded} from "../extractors/api";

const isAffect = (path: Path): path is AffectPath => "forms" in path;
const formsOf = (path: Path): NonNullable<AffectPath["forms"]> => (isAffect(path) && path.forms ? path.forms : []);

type Entry = {name: string; required?: boolean; schema: Schema};
const objectType = (entries: ReadonlyArray<Entry>): string =>
  `{ ${entries.map((e) => `${propertyKey(e.name)}${e.required ? "" : "?"}: ${schemaToType(e.schema)}, `).join("")}}`;
const allOptional = (entries: ReadonlyArray<{required?: boolean}> = []): boolean => entries.every((e) => !e.required);

const contentType = (path: Path): string => {
  const forms = formsOf(path);
  return forms.length
    ? forms.map((form) => form.types.map((type) => `'${type}'`).join(" | ")).join(" | ")
    : "'application/json'";
};
const headersType = (path: Path): string =>
  `{ 'Content-Type': ${contentType(path)}, ${extractHeaders(path)
    .map((h) => `${propertyKey(h.name)}${h.required ? "" : "?"}: ${schemaToType(h.schema)}, `)
    .join("")}}`;

const serverUnion = (servers: Server[]): string => servers.map((server) => `${server.name}Server`).join(" | ");
const serverDefault = (servers: Server[]): string | undefined => {
  const [first] = servers;
  return servers.length === 1 && first && !(first.values && first.values.length)
    ? `{ name: '${first.name}' }`
    : undefined;
};

const withInit = (init?: string): {initializer: string} | object => (init ? {initializer: init} : {});

const queriesParam = (path: Path): OptionalKind<ParameterDeclarationStructure> | undefined =>
  path.queries?.length
    ? {name: "queries", type: objectType(path.queries), ...withInit(allOptional(path.queries) ? "{}" : undefined)}
    : undefined;
const queryStringParam = (path: Path): OptionalKind<ParameterDeclarationStructure> | undefined =>
  path.querystring
    ? {name: "querystring", type: schemaToType(path.querystring), hasQuestionToken: true}
    : undefined;
const cookiesParam = (path: Path): OptionalKind<ParameterDeclarationStructure> | undefined =>
  path.cookies?.length
    ? {name: "cookies", type: objectType(path.cookies), ...withInit(allOptional(path.cookies) ? "{}" : undefined)}
    : undefined;
const headersParam = (path: Path): OptionalKind<ParameterDeclarationStructure> => ({
  name: "headers",
  type: headersType(path),
  ...withInit(allOptional(extractHeaders(path)) ? "{ 'Content-Type': 'application/json' }" : undefined),
});
const serverParam = (path: Path): OptionalKind<ParameterDeclarationStructure> | undefined =>
  path.servers?.length
    ? {name: "server", type: serverUnion(path.servers), ...withInit(serverDefault(path.servers))}
    : undefined;
const configParam = (): OptionalKind<ParameterDeclarationStructure> => ({
  name: "config",
  type: "AxiosRequestConfig",
  hasQuestionToken: true,
});
const compact = <T>(items: (T | undefined)[]): T[] => items.filter((item): item is T => item !== undefined);

const requestParams = (path: Path): OptionalKind<ParameterDeclarationStructure>[] => {
  const forms = formsOf(path);
  const names = parameterNames((path.parameters ?? []).map((p) => p.name));
  return compact([
    ...(path.parameters ?? []).map((p, i) => ({name: names[i]!, type: schemaToType(p.schema)})),
    forms.length ? {name: "form", type: forms.map((form) => schemaToType(form.schema)).join(" | ")} : undefined,
    queriesParam(path),
    queryStringParam(path),
    cookiesParam(path),
    headersParam(path),
    serverParam(path),
    configParam(),
  ]);
};
const configParams = (path: Path): OptionalKind<ParameterDeclarationStructure>[] =>
  compact([queriesParam(path), queryStringParam(path), cookiesParam(path), headersParam(path), serverParam(path), configParam()]);

const requestVariables = (path: Path): string =>
  compact([
    path.queries?.length ? "queries" : undefined,
    path.querystring ? "querystring" : undefined,
    path.cookies?.length ? "cookies" : undefined,
    "headers",
    path.servers?.length ? "server" : undefined,
    "config",
  ]).join(", ");

const AXIOS_METHODS = ["get", "post", "put", "patch", "delete", "head", "options"];

const requestBody = (api: Api, path: Path): string[] => {
  const forms = formsOf(path);
  const names = parameterNames((path.parameters ?? []).map((p) => p.name));
  const replaces = (path.parameters ?? [])
    .map((p, i) => `.replace("{${p.name}}", template('${p.name}', ${names[i]}, '${p.style ?? "simple"}', ${p.explode ?? false}, encodeURIComponent))`)
    .join("");
  void api;
  const call = AXIOS_METHODS.includes(path.method)
    ? `return this.axios.${path.method}(path, ${forms.length ? "_form, " : ""}requestConfig);`
    : `return this.axios.request({ ...requestConfig, method: "${path.method.toUpperCase()}", url: path${forms.length ? ", data: _form" : ""} });`;
  return compact([
    `const path = "${path.path}"${replaces};`,
    `const requestConfig = await this.#config.${path.name}(${requestVariables(path)});`,
    forms.length ? "const _form = formData(headers['Content-Type'], form);" : undefined,
    call,
  ]);
};

const configBody = (api: Api, path: Path): string[] => {
  const securities = path.securities ?? [];
  const params = compact([
    "...config?.params,",
    ...(path.queries ?? []).map((q) => `...query("${q.name}", ${propertyAccess("queries", q.name)}, '${q.style ?? "form"}', ${isExploded(q)}),`),
    path.querystring ? "...querystring," : undefined,
    ...securities.map((s) => (s.type === "apiKey" && s.in === "query" ? `${propertyKey(s.key)}: await this.security("${s.name}"),` : undefined)),
  ]);
  const cookieStatements = compact<string>([
    ...(path.cookies ?? []).map(
      (c) => {
        const value = propertyAccess("cookies", c.name);
        return `if (${value}) { _cookies += Object.entries(query('${c.name}', ${value}, 'form', ${c.explode ?? false})).reduce((pre, [key, value]) => \`\${pre}\${key}=\${value};\`, ''); }`;
      },
    ),
    ...securities.flatMap((s) =>
      s.type === "apiKey" && s.in === "cookie"
        ? [
            `const _cookie${s.name} = await this.security("${s.name}");`,
            `if (_cookie${s.name}) { _cookies += \`${s.key}=\${_cookie${s.name}};\`; }`,
          ]
        : [],
    ),
  ]);
  const headerStatements = compact<string>([
    ...extractHeaders(path).map(
      (h) => {
        const value = propertyAccess("headers", h.name);
        return `if (${value}) { _headers['${h.name}'] = template('${h.name}', ${value}, 'simple', ${h.explode ?? false}); }`;
      },
    ),
    ...securities.map((s) => {
      if (s.type === "apiKey" && s.in === "header") return `_headers['${s.key}'] = await this.security("${s.name}");`;
      if (s.type === "http" && s.scheme === "bearer") return `_headers['Authorization'] = \`Bearer \${await this.security("${s.name}")}\`;`;
      if (s.type === "oauth2" || s.type === "openIdConnect")
        return `_headers['Authorization'] = \`Bearer \${await this.security("${s.name}", [${s.scopes.map((x) => `"${x}"`).join(", ")}])}\`;`;
      return undefined;
    }),
  ]);
  const basic = securities.find((s): s is Extract<Security, {type: "http"}> => s.type === "http" && s.scheme === "basic");
  return [
    `const params = { ${params.join(" ")} };`,
    "let _cookies = config?.headers?.Cookie ?? '';",
    ...cookieStatements,
    "const _headers: Record<string, any> = Object.assign({ ...config?.headers, 'Content-Type': headers['Content-Type'] }, _cookies ? { Cookie: _cookies } : undefined);",
    ...headerStatements,
    `return { ${path.queries?.some(isArrayQuery) ? "paramsSerializer, " : ""}...config, ${basic ? `auth: await this.security("${basic.name}"), ` : ""}baseURL: config?.baseURL ? config.baseURL : ${api.title}Config.server(server), params, headers: _headers };`,
  ];
};

const serverTypeAlias = (server: Server): string => {
  const values = server.values?.length
    ? `; values: { ${server.values
        .map((v) => `${propertyKey(v.name)}: ${v.enums?.length ? v.enums.map((e) => `'${e}'`).join(" | ") : "string"} `)
        .join("")}}`
    : "";
  return `{ name: "${server.name}"${values} }`;
};

const serverMethodStatements = (servers: Server[]): string[] => [
  ...servers.map((server) => {
    const replaces = (server.values ?? [])
      .map((v) => `.replace('{${v.name}}', template('${v.name}', ${propertyAccess("server.values", v.name)}, 'simple', false))`)
      .join("");
    return `if ('${server.name}' === server.name) { return '${server.url}'${replaces}; }`;
  }),
  "throw new Error('Undefined server. please define server.');",
];

const utilImports = (api: Api): string[] => {
  const meta = extractApiMeta(api);
  return compact([
    meta.hasTemplate ? "template" : undefined,
    meta.hasQuery ? "query" : undefined,
    meta.hasArrayQuery ? "paramsSerializer" : undefined,
    meta.hasFormData ? "formData" : undefined,
  ]);
};

/**
 * Emit a single api file: the typed axios client class and its request-config class.
 */
export const emitApi = (api: Api, securities: Security[]): string =>
  render((sf) => {
    sf.addImportDeclaration({namedImports: ["AxiosResponse", "AxiosRequestConfig"], moduleSpecifier: "axios"});
    sf.addImportDeclaration({namedImports: ["AbstractApi", "AbstractConfig"], moduleSpecifier: "./abstractApi"});
    sf.addImportDeclaration({
      namedImports: securities.length ? ["Config", "Security"] : ["Config"],
      moduleSpecifier: "../config",
    });
    const utils = utilImports(api);
    if (utils.length) sf.addImportDeclaration({namedImports: utils, moduleSpecifier: "../utils"});
    if (api.imports.length) sf.addImportDeclaration({namedImports: api.imports.map((m) => m.title), moduleSpecifier: "../models"});

    api.servers.forEach((server) => sf.addTypeAlias({name: `${server.name}Server`, type: serverTypeAlias(server)}));

    const apiClass = sf.addClass({isExported: true, name: api.title, extends: "AbstractApi", docs: docs({title: api.title})});
    apiClass.addProperty({name: "#config", isReadonly: true, type: `${api.title}Config`});
    apiClass.addConstructor({
      docs: docs({title: "constructor"}),
      parameters: [{name: "config", type: "Config", initializer: "{}"}],
      statements: ["super(config);", `this.#config = new ${api.title}Config(${securities.length ? "config.security" : ""});`],
    });
    api.paths.forEach((path) =>
      apiClass.addMethod({
        scope: Scope.Public,
        isAsync: true,
        name: path.name,
        docs: docs({title: path.name, async: true}),
        parameters: requestParams(path),
        returnType: `Promise<AxiosResponse${path.schema ? `<${schemaToType(path.schema)}>` : ""}>`,
        statements: requestBody(api, path),
      }),
    );

    const configClass = sf.addClass({name: `${api.title}Config`, extends: "AbstractConfig"});
    if (securities.length)
      configClass.addConstructor({
        parameters: [{name: "security", type: "Security", initializer: "{}"}],
        statements: ["super(security);"],
      });
    configClass.addMethod({
      isStatic: true,
      scope: Scope.Private,
      name: "server",
      parameters: [{name: "server", type: serverUnion(api.servers.length ? api.servers : api.paths[0]?.servers ?? [])}],
      statements: serverMethodStatements(api.servers.length ? api.servers : api.paths[0]?.servers ?? []),
    });
    api.paths.forEach((path) =>
      configClass.addMethod({
        scope: Scope.Public,
        isAsync: true,
        name: path.name,
        parameters: configParams(path),
        returnType: "Promise<AxiosRequestConfig>",
        statements: configBody(api, path),
      }),
    );
  });

/**
 * Emit apis/index.ts re-exporting every api.
 */
export const emitApisIndex = (apis: Api[]): string =>
  render((sf) => apis.forEach((api) => sf.addExportDeclaration({moduleSpecifier: `./${api.filename}`})));
