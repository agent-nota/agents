import path from 'node:path';

export type JsonSchema = boolean | JsonSchemaObject;

export interface JsonSchemaObject {
  $schema?: string;
  title?: string;
  description?: string;
  type?: string;
  const?: unknown;
  enum?: unknown[];
  $ref?: string;
  $defs?: Record<string, JsonSchema>;
  properties?: Record<string, JsonSchema>;
  patternProperties?: Record<string, JsonSchema>;
  additionalProperties?: JsonSchema;
  required?: string[];
  items?: JsonSchema;
  allOf?: JsonSchema[];
  if?: JsonSchema;
  then?: JsonSchema;
}

interface CompileContext {
  currentFile: string;
  schemas: Record<string, JsonSchemaObject>;
  rootTypeNames: Map<string, string>;
  defTypeNames: Map<string, string>;
}

const VALID_IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const PREFERRED_SCHEMA_ORDER = ['agent.schema.json', 'agents.schema.json', 'by-vendor.schema.json'];

function isSchemaObject(value: JsonSchema | undefined): value is JsonSchemaObject {
  return typeof value === 'object' && value !== null;
}

function isObjectSchema(schema: JsonSchemaObject): boolean {
  return schema.type === 'object' || schema.properties !== undefined || schema.patternProperties !== undefined;
}

function toPascalCase(raw: string): string {
  return raw
    .split(/[^a-zA-Z0-9]+/)
    .filter((part) => part.length > 0)
    .map((part) => `${part[0]?.toUpperCase() ?? ''}${part.slice(1)}`)
    .join('');
}

function formatPropertyKey(key: string): string {
  return VALID_IDENTIFIER.test(key) ? key : JSON.stringify(key);
}

function formatJsDoc(description: string | undefined, indent: string): string {
  if (!description) {
    return '';
  }
  return `${indent}/** ${description.replaceAll('*/', '*\\/')} */\n`;
}

function orderedSchemaFiles(schemas: Record<string, JsonSchemaObject>): string[] {
  const present = new Set(Object.keys(schemas));
  const ordered: string[] = [];

  for (const preferred of PREFERRED_SCHEMA_ORDER) {
    if (present.has(preferred)) {
      ordered.push(preferred);
      present.delete(preferred);
    }
  }

  return [...ordered, ...[...present].toSorted()];
}

function resolveRefTypeName(ref: string, ctx: CompileContext): string {
  const hashIndex = ref.indexOf('#');
  const filePart = hashIndex === -1 ? ref : ref.slice(0, hashIndex);
  const pointerPart = hashIndex === -1 ? '' : ref.slice(hashIndex + 1);
  const targetFile = filePart.length > 0 ? path.posix.basename(filePart) : ctx.currentFile;
  const targetRoot = ctx.schemas[targetFile];

  if (!targetRoot) {
    throw new Error(`Unresolved JSON Schema $ref "${ref}" in "${ctx.currentFile}".`);
  }

  if (pointerPart === '') {
    const rootTypeName = ctx.rootTypeNames.get(targetFile);
    if (!rootTypeName) {
      throw new Error(`Missing root type name for schema "${targetFile}".`);
    }
    return rootTypeName;
  }

  if (pointerPart.startsWith('/$defs/')) {
    const defName = pointerPart.slice('/$defs/'.length);
    const defKey = `${targetFile}#/$defs/${defName}`;
    const defTypeName = ctx.defTypeNames.get(defKey);
    if (targetRoot.$defs?.[defName] !== undefined && defTypeName) {
      return defTypeName;
    }
  }

  throw new Error(`Unsupported or unresolved JSON Schema $ref "${ref}" in "${ctx.currentFile}".`);
}

function expandConditionalAllOf(schema: JsonSchemaObject): JsonSchemaObject[] | null {
  if (!Array.isArray(schema.allOf) || schema.allOf.length === 0) {
    return null;
  }

  let discriminantKey: string | null = null;
  const branches: Array<{
    constValue: unknown;
    ifSchema: JsonSchemaObject;
    thenSchema: JsonSchemaObject;
  }> = [];

  for (const entry of schema.allOf) {
    if (!isSchemaObject(entry) || !isSchemaObject(entry.if) || !isSchemaObject(entry.then)) {
      throw new Error('Unsupported "allOf" branch without "if"/"then" object schemas.');
    }

    const ifProps = Object.entries(entry.if.properties ?? {});
    const [propName, propCondition] = ifProps[0] ?? [];
    if (ifProps.length !== 1 || !propName || !isSchemaObject(propCondition) || !('const' in propCondition)) {
      throw new Error('Unsupported "if" condition in "allOf"; expected a single "const" property.');
    }

    if (discriminantKey !== null && discriminantKey !== propName) {
      throw new Error(`Conflicting "allOf" discriminant properties: "${discriminantKey}" vs "${propName}".`);
    }
    discriminantKey = propName;

    branches.push({
      constValue: propCondition.const,
      ifSchema: entry.if,
      thenSchema: entry.then,
    });
  }

  if (discriminantKey === null) {
    return null;
  }

  const baseProperties = schema.properties ?? {};
  const baseRequired = schema.required ?? [];

  return branches.map((branch) => {
    const variantProperties: Record<string, JsonSchema> = {
      ...baseProperties,
      [discriminantKey]: { const: branch.constValue },
    };
    const variantRequired = new Set<string>([
      ...baseRequired,
      ...(branch.ifSchema.required ?? []),
      ...(branch.thenSchema.required ?? []),
    ]);

    for (const [propName, constraint] of Object.entries(branch.thenSchema.properties ?? {})) {
      if (constraint === false) {
        variantProperties[propName] = false;
        variantRequired.delete(propName);
      } else if (constraint !== true) {
        variantProperties[propName] = constraint;
      }
    }

    return {
      type: 'object',
      properties: variantProperties,
      required: [...variantRequired],
      patternProperties: schema.patternProperties,
      additionalProperties: schema.additionalProperties,
    };
  });
}

function renderObjectMembers(schema: JsonSchemaObject, ctx: CompileContext, indent: string): string[] {
  const memberIndent = `${indent}  `;
  const requiredSet = new Set(schema.required ?? []);
  const lines: string[] = [];
  const declaredPropertyTypes: string[] = [];

  for (const [propName, propSchema] of Object.entries(schema.properties ?? {})) {
    const key = formatPropertyKey(propName);
    if (propSchema === false) {
      lines.push(`${memberIndent}${key}?: never;`);
      continue;
    }

    const isRequired = requiredSet.has(propName);
    const propType = compileSchemaExpression(propSchema, ctx, memberIndent);
    const jsDoc = isSchemaObject(propSchema) ? formatJsDoc(propSchema.description, memberIndent) : '';
    lines.push(`${jsDoc}${memberIndent}${key}${isRequired ? '' : '?'}: ${propType};`);
    declaredPropertyTypes.push(propType);
    if (!isRequired) {
      declaredPropertyTypes.push('undefined');
    }
  }

  const patternValueTypes = Object.values(schema.patternProperties ?? {}).map((patternSchema) =>
    compileSchemaExpression(patternSchema, ctx, memberIndent)
  );
  if (patternValueTypes.length > 0) {
    const compatibleTypes = [...new Set([...declaredPropertyTypes, ...patternValueTypes])];
    lines.push(`${memberIndent}[key: string]: ${compatibleTypes.join(' | ')};`);
  }

  return lines;
}

function renderObjectLiteral(schema: JsonSchemaObject, ctx: CompileContext, indent: string): string {
  const lines = renderObjectMembers(schema, ctx, indent);
  return lines.length === 0 ? 'Record<string, never>' : `{\n${lines.join('\n')}\n${indent}}`;
}

function compileSchemaExpression(schema: JsonSchema, ctx: CompileContext, indent: string): string {
  if (schema === false) {
    return 'never';
  }
  if (schema === true) {
    return 'unknown';
  }

  if (typeof schema.$ref === 'string') {
    return resolveRefTypeName(schema.$ref, ctx);
  }

  if ('const' in schema) {
    return JSON.stringify(schema.const);
  }

  if (Array.isArray(schema.enum)) {
    return schema.enum.map((value) => JSON.stringify(value)).join(' | ');
  }

  if (schema.type === 'array' || schema.items !== undefined) {
    const itemType = schema.items !== undefined ? compileSchemaExpression(schema.items, ctx, indent) : 'unknown';
    const needsParens = itemType.includes(' | ') || itemType.includes('\n');
    return needsParens ? `(${itemType})[]` : `${itemType}[]`;
  }

  if (isObjectSchema(schema)) {
    return renderObjectLiteral(schema, ctx, indent);
  }

  if (schema.type === 'string') {
    return 'string';
  }

  throw new Error(`Unsupported JSON Schema construct in "${ctx.currentFile}": ${JSON.stringify(schema)}`);
}

function renderTopLevelDeclaration(typeName: string, schema: JsonSchema, ctx: CompileContext): string {
  const jsDoc = isSchemaObject(schema) ? formatJsDoc(schema.description, '') : '';
  if (isSchemaObject(schema)) {
    const conditionalVariants = expandConditionalAllOf(schema);
    if (conditionalVariants !== null) {
      const variants = conditionalVariants
        .map((variant) => `  | ${renderObjectLiteral(variant, ctx, '    ')}`)
        .join('\n');
      return `${jsDoc}export type ${typeName} =\n${variants};`;
    }

    if (
      typeof schema.$ref !== 'string' &&
      !('const' in schema) &&
      !Array.isArray(schema.enum) &&
      isObjectSchema(schema)
    ) {
      const lines = renderObjectMembers(schema, ctx, '');
      return `${jsDoc}export interface ${typeName} {\n${lines.join('\n')}\n}`;
    }
  }

  return `${jsDoc}export type ${typeName} = ${compileSchemaExpression(schema, ctx, '')};`;
}

export function generateDeclarationFile(schemas: Record<string, JsonSchemaObject>): string {
  const schemaFiles = orderedSchemaFiles(schemas);
  const rootTypeNames = new Map<string, string>();
  const defTypeNames = new Map<string, string>();
  const usedTypeNames = new Set<string>();

  for (const fileName of schemaFiles) {
    const schema = schemas[fileName];
    if (!schema) {
      continue;
    }

    const fallbackName = fileName.replace(/\.schema\.json$/, '').replace(/\.json$/, '');
    const rootName = toPascalCase(schema.title ?? fallbackName);
    if (usedTypeNames.has(rootName)) {
      throw new Error(`Duplicate generated TypeScript type name "${rootName}" from "${fileName}".`);
    }
    usedTypeNames.add(rootName);
    rootTypeNames.set(fileName, rootName);

    for (const defName of Object.keys(schema.$defs ?? {})) {
      const typeName = toPascalCase(defName);
      if (usedTypeNames.has(typeName)) {
        throw new Error(`Duplicate generated TypeScript type name "${typeName}" from "${fileName}#/$defs/${defName}".`);
      }
      usedTypeNames.add(typeName);
      defTypeNames.set(`${fileName}#/$defs/${defName}`, typeName);
    }
  }

  const blocks: string[] = ['// Generated from JSON Schemas in schema/. Do not edit manually.'];

  for (const fileName of schemaFiles) {
    const schema = schemas[fileName];
    if (!schema) {
      continue;
    }

    const ctx: CompileContext = {
      currentFile: fileName,
      schemas,
      rootTypeNames,
      defTypeNames,
    };

    for (const [defName, defSchema] of Object.entries(schema.$defs ?? {})) {
      const defTypeName = defTypeNames.get(`${fileName}#/$defs/${defName}`);
      if (defTypeName) {
        blocks.push(renderTopLevelDeclaration(defTypeName, defSchema, ctx));
      }
    }

    const rootTypeName = rootTypeNames.get(fileName);
    if (rootTypeName) {
      blocks.push(renderTopLevelDeclaration(rootTypeName, schema, ctx));
    }
  }

  const mergedDatasetTypeName = rootTypeNames.get('agents.schema.json');
  if (!mergedDatasetTypeName) {
    throw new Error('Missing "agents.schema.json" when generating root declaration export.');
  }

  blocks.push(`declare const agents: ${mergedDatasetTypeName};\nexport default agents;`);

  return `${blocks.join('\n\n')}\n`;
}
