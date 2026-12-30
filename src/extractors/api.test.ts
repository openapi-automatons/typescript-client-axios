import {QueryParameter} from "@automatons/parser";
import {extractApiMeta} from "./api";

it('should extract meta', () => {
  expect(extractApiMeta({
    title: 'test',
    filename: 'test',
    servers: [],
    imports: [],
    paths: []
  }))
    .toEqual({hasQuery: false, hasArrayQuery: false, hasTemplate: false, hasFormData: false});
  expect(extractApiMeta({
    title: 'test',
    filename: 'test',
    servers: [{name: 'test', url: 'test', values: [{name: '', defaultValue: '', enums: []}]}],
    imports: [],
    paths: []
  }))
    .toEqual({hasQuery: false, hasArrayQuery: false, hasTemplate: true, hasFormData: false});
  expect(extractApiMeta({
    title: 'test',
    filename: 'test',
    servers: [],
    imports: [],
    paths: [{
      name: '',
      method: 'get',
      path: '',
      queries: [{name: 'test', schema: {type: 'string'}, style: 'form'}],
      servers: []
    }]
  }))
    .toEqual({hasQuery: true, hasArrayQuery: false, hasTemplate: false, hasFormData: false});
  expect(extractApiMeta({
    title: 'test',
    filename: 'test',
    servers: [],
    imports: [],
    paths: [{
      name: '',
      method: 'post',
      path: '',
      forms: [{types: ['application/json'], schema: {type: 'string'}}],
      queries: [],
      servers: []
    }]
  }))
    .toEqual({hasQuery: false, hasArrayQuery: false, hasTemplate: false, hasFormData: true});
});

it.each<[boolean, QueryParameter]>([
  [true, {name: 'test', schema: {type: 'array'}, style: 'form'}],
  [true, {name: 'test', schema: {type: 'array'}, style: 'form', explode: true}],
  [true, {name: 'test', schema: {type: 'model', name: 'Test'}, style: 'form'}],
  [false, {name: 'test', schema: {type: 'array'}, style: 'form', explode: false}],
  [false, {name: 'test', schema: {type: 'array'}, style: 'pipeDelimited', explode: true}],
  [false, {name: 'test', schema: {type: 'string'}, style: 'form'}],
])('should extract %s for the array query %j', (expected, query) => {
  const paths = [{name: '', method: 'get', path: '', queries: [query], servers: []}];
  expect(extractApiMeta({title: 'test', filename: 'test', servers: [], imports: [], paths}).hasArrayQuery).toBe(expected);
});
