import { createRequire } from "node:module";
import assert from "node:assert/strict";
const {Ajv}=createRequire(new URL("../../../../../packages/plugin/runtime/package.json",import.meta.url))("ajv");
const compiler=new Ajv({strict:false,addUsedSchema:false});
export const assertSupportedJsonSchema=schema=>compiler.compile(schema);
export const assertObjectJsonSchema=schema=>{
  assert.equal(schema.type,"object");
  assertSupportedJsonSchema(schema);
};
export const validateJsonSchemaValue=(schema,value)=>{
  const validate=compiler.compile(schema);
  return validate(value)?[]:validate.errors;
};
