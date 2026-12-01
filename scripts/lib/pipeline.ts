import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { ErrorObject, ValidateFunction } from 'ajv';
import { generateDeclarationFile, type JsonSchemaObject } from './schema-types.ts';

// Ajv 8 以 CommonJS 发布；ESM 脚本通过 createRequire 加载，避免默认导入的互操作差异。
const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020') as new (options?: Record<string, unknown>) => AjvInstance;
const addFormats = require('ajv-formats') as (ajv: unknown) => void;

interface AjvInstance {
  addSchema(schema: object, key: string): void;
  getSchema(key: string): ValidateFunction | undefined;
  errorsText(errors?: ErrorObject[] | null): string;
}

export type PipelineErrorCode =
  | 'SOURCE_DIR_ERROR'
  | 'ARCHIVE_DIR_ERROR'
  | 'INVALID_JSON'
  | 'INVALID_FILENAME'
  | 'FILENAME_ID_MISMATCH'
  | 'DUPLICATE_ID'
  | 'DUPLICATE_ALIAS'
  | 'ALIAS_ID_COLLISION'
  | 'ARCHIVED_ID_REUSED'
  | 'MISSING_PRECEDENCE_COVERAGE'
  | 'ICON_PATH_INVALID'
  | 'ICON_NOT_FOUND'
  | 'ICON_NOT_FILE'
  | 'SCHEMA_VALIDATION_ERROR';

export interface PipelineError {
  code: PipelineErrorCode;
  agentId?: string;
  file?: string;
  jsonPath?: string;
  message: string;
}

export function formatPipelineError(error: PipelineError): string {
  const details: string[] = [];
  if (error.agentId) {
    details.push(`agent=${error.agentId}`);
  }
  if (error.file) {
    details.push(`file=${error.file}`);
  }
  if (error.jsonPath) {
    details.push(`path=${error.jsonPath}`);
  }
  const location = details.length > 0 ? ` ${details.join(' ')}` : '';
  return `[${error.code}]${location}: ${error.message}`;
}

const SCOPES = ['managed', 'user', 'project', 'project_local'] as const;

export type Scope = (typeof SCOPES)[number];
export type LocationKind = 'file' | 'directory';
export type LocationFormat = 'json' | 'jsonc' | 'toml' | 'yaml' | 'markdown' | 'text' | 'other';
export type Surface = 'cli' | 'ide' | 'desktop' | 'web';
export type Platform = 'darwin' | 'linux' | 'win32';

export interface OtherLink {
  title: string;
  url: string;
}

export interface SectionLinks {
  official?: string;
  docs: string;
  github?: string;
  changelog?: string;
  other?: OtherLink[];
}

export interface IdentityLinks extends SectionLinks {
  official: string;
}

export interface LocationPaths {
  default: string;
  darwin?: string;
  linux?: string;
  win32?: string;
}

export interface AgentLocation {
  scope: Scope;
  kind: LocationKind;
  format?: LocationFormat;
  paths: LocationPaths;
  surfaces: Surface[];
  description?: string;
}

export interface AgentSection {
  precedence?: Scope[];
  links: SectionLinks;
  last_verified: string;
  description?: string;
  locations: AgentLocation[];
}

export interface AgentIdentity {
  vendor: {
    id: string;
    name: string;
  };
  display_name: string;
  description?: string;
  status: 'active' | 'deprecated' | 'discontinued';
  aliases?: string[];
  surfaces: Surface[];
  platforms: Platform[];
  links: IdentityLinks;
  last_verified: string;
}

export interface AgentIcon {
  color?: string;
  light?: string;
  dark?: string;
}

export interface AgentRecord {
  $schema?: string;
  id: string;
  identity: AgentIdentity;
  icon?: AgentIcon;
  context?: AgentSection;
  mcp?: AgentSection;
  skills?: AgentSection;
  configuration?: AgentSection;
}

export type MergedAgentRecord = Omit<AgentRecord, '$schema'>;

export type MergedDataset = {
  $schema: string;
} & Record<string, string | MergedAgentRecord>;

export type ByVendorIndex = {
  $schema: string;
} & Record<string, string | string[]>;

export interface PipelineArtifacts {
  agents: MergedDataset;
  byVendor: ByVendorIndex;
  perAgent: Record<string, AgentRecord>;
  schemas: Record<string, string>;
  entryJs: string;
  entryDts: string;
}

export interface PipelineOptions {
  /** Repository root containing agents/, schema/, icons/, deprecated/, and dist/. */
  rootDir?: string;
  /** Direct source directory. Kept for low-level callers; schemas fall back to the repository schema/. */
  sourceDir?: string;
  schemaDir?: string;
  outputDir?: string;
  write?: boolean;
}

export interface PipelineResult {
  ok: boolean;
  errors: PipelineError[];
  artifacts: PipelineArtifacts | null;
}

interface CompiledSchemas {
  ajv: AjvInstance;
  schemas: Record<string, string>;
  parsedSchemas: Record<string, JsonSchemaObject>;
  validateAgent: ValidateFunction;
  validateMergedDataset: ValidateFunction;
  validateByVendorIndex: ValidateFunction;
}

const REPO_SCHEMA_DIR = path.resolve(import.meta.dirname, '../../schema');
const MERGED_SCHEMA_POINTER = './schema/agents.schema.json';
const BY_VENDOR_SCHEMA_POINTER = './schema/by-vendor.schema.json';
const PER_AGENT_SCHEMA_POINTER = '../schema/agent.schema.json';
const ENTRY_JS_CONTENT = 'import agents from "./agents.json" with { type: "json" };\n\nexport default agents;\n';
const KEBAB_CASE_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export const CONFIG_SECTION_NAMES = ['context', 'mcp', 'skills', 'configuration'] as const;
export type SectionName = 'identity' | (typeof CONFIG_SECTION_NAMES)[number];
const VALID_SCOPES = new Set<string>(SCOPES);

export function compareAscii(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function formatJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function escapeJsonPointer(token: string): string {
  return token.replaceAll('~', '~0').replaceAll('/', '~1');
}

function getAdditionalProperty(error: ErrorObject): string | undefined {
  if (error.keyword === 'additionalProperties' && typeof error.params.additionalProperty === 'string') {
    return error.params.additionalProperty;
  }
  return undefined;
}

function getErrorJsonPath(error: ErrorObject): string {
  const additionalProperty = getAdditionalProperty(error);
  if (additionalProperty !== undefined) {
    return `${error.instancePath}/${escapeJsonPointer(additionalProperty)}`;
  }

  if (error.keyword === 'required' && typeof error.params.missingProperty === 'string') {
    return `${error.instancePath}/${escapeJsonPointer(error.params.missingProperty)}`;
  }

  return error.instancePath || '/';
}

function formatSchemaErrorMessage(error: ErrorObject): string {
  if (error.keyword === 'false schema') {
    const propertyName = error.instancePath.split('/').at(-1);
    if (propertyName === 'format') {
      return 'must NOT specify "format" when kind is "directory"';
    }
    return propertyName ? `property "${propertyName}" is not allowed` : 'value is not allowed';
  }

  const baseMessage = error.message ?? 'schema validation failed';
  const additionalProperty = getAdditionalProperty(error);
  if (additionalProperty !== undefined) {
    return `${baseMessage} ("${additionalProperty}")`;
  }
  return baseMessage;
}

function filterRedundantSchemaErrors(schemaErrors: ErrorObject[]): ErrorObject[] {
  return schemaErrors.filter((error) => {
    if (error.keyword !== 'if') {
      return true;
    }
    const prefix = error.instancePath === '' ? '/' : `${error.instancePath}/`;
    return !schemaErrors.some(
      (other) =>
        other !== error &&
        other.keyword !== 'if' &&
        (other.instancePath === error.instancePath || other.instancePath.startsWith(prefix))
    );
  });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function listJsonFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => entry.name)
    .toSorted(compareAscii);
}

async function loadArchivedIds(deprecatedDir: string): Promise<{ ids: Set<string>; errors: PipelineError[] }> {
  try {
    const entries = await readdir(deprecatedDir, { withFileTypes: true });
    return {
      ids: new Set(
        entries
          .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
          .map((entry) => entry.name.slice(0, -'.json'.length))
      ),
      errors: [],
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { ids: new Set(), errors: [] };
    }
    return {
      ids: new Set(),
      errors: [
        {
          code: 'ARCHIVE_DIR_ERROR',
          message: `Failed to read deprecated directory "${deprecatedDir}": ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
    };
  }
}

async function validateIcons(
  record: AgentRecord,
  fileName: string,
  rootDir: string,
  iconsDir: string
): Promise<PipelineError[]> {
  const errors: PipelineError[] = [];

  for (const [variant, relativePath] of Object.entries(record.icon ?? {})) {
    if (typeof relativePath !== 'string') {
      continue;
    }

    const iconPath = path.resolve(rootDir, relativePath);
    if (path.isAbsolute(relativePath) || !iconPath.startsWith(iconsDir + path.sep)) {
      errors.push({
        code: 'ICON_PATH_INVALID',
        agentId: record.id,
        file: fileName,
        jsonPath: `/icon/${variant}`,
        message: `Icon "${variant}" must stay under icons/: ${relativePath}`,
      });
      continue;
    }

    try {
      const iconStat = await stat(iconPath);
      if (!iconStat.isFile()) {
        errors.push({
          code: 'ICON_NOT_FILE',
          agentId: record.id,
          file: fileName,
          jsonPath: `/icon/${variant}`,
          message: `Icon "${variant}" must point to a file: ${relativePath}`,
        });
      }
    } catch {
      errors.push({
        code: 'ICON_NOT_FOUND',
        agentId: record.id,
        file: fileName,
        jsonPath: `/icon/${variant}`,
        message: `Icon "${variant}" not found or unreadable: ${relativePath}`,
      });
    }
  }

  return errors;
}

async function loadSchemas(schemaDir: string): Promise<CompiledSchemas> {
  const schemaFiles = await listJsonFiles(schemaDir);
  const schemas: Record<string, string> = {};
  const parsedSchemas: Record<string, JsonSchemaObject> = {};
  for (const schemaFile of schemaFiles) {
    const raw = await readFile(path.join(schemaDir, schemaFile), 'utf8');
    schemas[schemaFile] = raw;
    parsedSchemas[schemaFile] = JSON.parse(raw) as JsonSchemaObject;
  }

  const agentSchema = parsedSchemas['agent.schema.json'];
  const agentsSchema = parsedSchemas['agents.schema.json'];
  const byVendorSchema = parsedSchemas['by-vendor.schema.json'];
  if (!agentSchema || !agentsSchema || !byVendorSchema) {
    throw new Error(
      `Missing required schema files (agent.schema.json, agents.schema.json, by-vendor.schema.json) in "${schemaDir}"`
    );
  }

  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats(ajv);
  ajv.addSchema(agentSchema, 'agent.schema.json');
  ajv.addSchema(agentsSchema, 'agents.schema.json');
  ajv.addSchema(byVendorSchema, 'by-vendor.schema.json');

  const validateAgent = ajv.getSchema('agent.schema.json');
  const validateMergedDataset = ajv.getSchema('agents.schema.json');
  const validateByVendorIndex = ajv.getSchema('by-vendor.schema.json');
  if (!validateAgent || !validateMergedDataset || !validateByVendorIndex) {
    throw new Error('Failed to compile Agent, Merged dataset, or By-vendor schemas');
  }

  return {
    ajv,
    schemas,
    parsedSchemas,
    validateAgent,
    validateMergedDataset,
    validateByVendorIndex,
  };
}

interface ParsedAgentEntry {
  fileName: string;
  fileStem: string;
  agentId?: string;
  parsed: unknown;
}

function validateCrossFileUniqueness(parsedEntries: ParsedAgentEntry[]): PipelineError[] {
  const errors: PipelineError[] = [];
  const seenIds = new Map<string, string>();
  const orderedEntriesForIds = parsedEntries.toSorted((a, b) => {
    const aMatches = a.agentId !== undefined && a.fileStem === a.agentId ? 0 : 1;
    const bMatches = b.agentId !== undefined && b.fileStem === b.agentId ? 0 : 1;
    if (aMatches !== bMatches) {
      return aMatches - bMatches;
    }
    return compareAscii(a.fileName, b.fileName);
  });

  for (const entry of orderedEntriesForIds) {
    if (entry.agentId === undefined) {
      continue;
    }
    const existingFile = seenIds.get(entry.agentId);
    if (existingFile !== undefined) {
      errors.push({
        code: 'DUPLICATE_ID',
        agentId: entry.agentId,
        file: entry.fileName,
        jsonPath: '/id',
        message: `Duplicate Agent id "${entry.agentId}" (already declared in "${existingFile}").`,
      });
    } else {
      seenIds.set(entry.agentId, entry.fileName);
    }
  }

  const seenAliases = new Map<string, string>();
  for (const entry of parsedEntries) {
    if (!isPlainObject(entry.parsed) || !isPlainObject(entry.parsed.identity)) {
      continue;
    }
    const aliases = entry.parsed.identity.aliases;
    if (!Array.isArray(aliases)) {
      continue;
    }
    for (const [index, alias] of aliases.entries()) {
      if (typeof alias !== 'string' || alias.length === 0) {
        continue;
      }
      const collidingIdFile = seenIds.get(alias);
      if (collidingIdFile !== undefined) {
        errors.push({
          code: 'ALIAS_ID_COLLISION',
          agentId: entry.agentId,
          file: entry.fileName,
          jsonPath: `/identity/aliases/${index}`,
          message: `Alias "${alias}" collides with existing Agent id "${alias}" (declared in "${collidingIdFile}").`,
        });
      }
      const existingAliasFile = seenAliases.get(alias);
      if (existingAliasFile !== undefined) {
        errors.push({
          code: 'DUPLICATE_ALIAS',
          agentId: entry.agentId,
          file: entry.fileName,
          jsonPath: `/identity/aliases/${index}`,
          message: `Duplicate Alias "${alias}" (already declared in "${existingAliasFile}").`,
        });
      } else {
        seenAliases.set(alias, entry.fileName);
      }
    }
  }

  return errors;
}

function validatePrecedenceCoverage(parsedEntries: ParsedAgentEntry[]): PipelineError[] {
  const errors: PipelineError[] = [];

  for (const entry of parsedEntries) {
    if (!isPlainObject(entry.parsed)) {
      continue;
    }

    for (const sectionName of CONFIG_SECTION_NAMES) {
      const section = entry.parsed[sectionName];
      if (!isPlainObject(section)) {
        continue;
      }

      if (!Array.isArray(section.precedence) || !Array.isArray(section.locations)) {
        continue;
      }

      const precedenceScopes = new Set<string>();
      for (const scope of section.precedence) {
        if (typeof scope === 'string') {
          precedenceScopes.add(scope);
        }
      }

      const locationScopes = new Set<string>();
      for (const location of section.locations) {
        if (isPlainObject(location) && typeof location.scope === 'string' && VALID_SCOPES.has(location.scope)) {
          locationScopes.add(location.scope);
        }
      }

      const missingScopes = [...locationScopes].filter((scope) => !precedenceScopes.has(scope)).toSorted(compareAscii);

      for (const scope of missingScopes) {
        errors.push({
          code: 'MISSING_PRECEDENCE_COVERAGE',
          agentId: entry.agentId,
          file: entry.fileName,
          jsonPath: `/${sectionName}/precedence`,
          message: `Section "${sectionName}" precedence omits Scope "${scope}" used by its locations.`,
        });
      }
    }
  }

  return errors;
}

interface ValidationContext {
  rootDir?: string;
  iconsDir?: string;
  archivedIds?: Set<string>;
}

async function loadAndValidateAgents(
  sourceDir: string,
  agentFiles: string[],
  validateAgent: ValidateFunction,
  context: ValidationContext = {}
): Promise<{ records: AgentRecord[]; errors: PipelineError[] }> {
  const errors: PipelineError[] = [];
  const records: AgentRecord[] = [];
  const parsedEntries: ParsedAgentEntry[] = [];

  for (const fileName of agentFiles) {
    const fileStem = fileName.slice(0, -'.json'.length);
    const raw = await readFile(path.join(sourceDir, fileName), 'utf8');

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      errors.push({
        code: 'INVALID_JSON',
        file: fileName,
        message: `Failed to parse JSON in "${fileName}": ${error instanceof Error ? error.message : String(error)}`,
      });
      continue;
    }

    const agentId =
      isPlainObject(parsed) && typeof parsed.id === 'string' && parsed.id.length > 0 ? parsed.id : undefined;

    parsedEntries.push({ fileName, fileStem, agentId, parsed });

    if (!KEBAB_CASE_PATTERN.test(fileStem)) {
      errors.push({
        code: 'INVALID_FILENAME',
        agentId,
        file: fileName,
        message: `Filename "${fileName}" must use lowercase kebab-case.`,
      });
    }

    if (agentId !== undefined && fileStem !== agentId) {
      errors.push({
        code: 'FILENAME_ID_MISMATCH',
        agentId,
        file: fileName,
        jsonPath: '/id',
        message: `Filename stem "${fileStem}" does not match Agent id "${agentId}".`,
      });
    }

    if (!validateAgent(parsed) && validateAgent.errors) {
      for (const schemaError of filterRedundantSchemaErrors(validateAgent.errors)) {
        errors.push({
          code: 'SCHEMA_VALIDATION_ERROR',
          agentId,
          file: fileName,
          jsonPath: getErrorJsonPath(schemaError),
          message: formatSchemaErrorMessage(schemaError),
        });
      }
      continue;
    }

    if (context.archivedIds?.has(fileStem)) {
      errors.push({
        code: 'ARCHIVED_ID_REUSED',
        agentId,
        file: fileName,
        jsonPath: '/id',
        message: `Agent id "${fileStem}" is already archived in deprecated/${fileStem}.json and cannot be reused.`,
      });
    }

    if (context.rootDir && context.iconsDir) {
      errors.push(...(await validateIcons(parsed as AgentRecord, fileName, context.rootDir, context.iconsDir)));
    }

    records.push(parsed as AgentRecord);
  }

  errors.push(...validateCrossFileUniqueness(parsedEntries));
  errors.push(...validatePrecedenceCoverage(parsedEntries));

  return { records, errors };
}

function buildArtifacts(records: AgentRecord[], compiled: CompiledSchemas): PipelineArtifacts {
  const sortedRecords = records.toSorted((a, b) => compareAscii(a.id, b.id));
  const agents: MergedDataset = { $schema: MERGED_SCHEMA_POINTER };
  const perAgent: Record<string, AgentRecord> = {};
  const vendorMap = new Map<string, string[]>();

  for (const record of sortedRecords) {
    const { $schema: _ignoredSchema, ...mergedRecord } = record;
    agents[record.id] = mergedRecord;
    perAgent[record.id] = {
      $schema: PER_AGENT_SCHEMA_POINTER,
      ...mergedRecord,
    };

    const vendorId = record.identity.vendor.id;
    const vendorAgents = vendorMap.get(vendorId) ?? [];
    vendorAgents.push(record.id);
    vendorMap.set(vendorId, vendorAgents);
  }

  const byVendor: ByVendorIndex = { $schema: BY_VENDOR_SCHEMA_POINTER };
  for (const vendorId of [...vendorMap.keys()].toSorted(compareAscii)) {
    const agentIds = vendorMap.get(vendorId) ?? [];
    byVendor[vendorId] = agentIds.toSorted(compareAscii);
  }

  if (!compiled.validateMergedDataset(agents)) {
    throw new Error(
      `Generated Merged dataset failed schema validation: ${compiled.ajv.errorsText(compiled.validateMergedDataset.errors)}`
    );
  }

  if (!compiled.validateByVendorIndex(byVendor)) {
    throw new Error(
      `Generated By-vendor index failed schema validation: ${compiled.ajv.errorsText(compiled.validateByVendorIndex.errors)}`
    );
  }

  return {
    agents,
    byVendor,
    perAgent,
    schemas: compiled.schemas,
    entryJs: ENTRY_JS_CONTENT,
    entryDts: generateDeclarationFile(compiled.parsedSchemas),
  };
}

async function writeArtifacts(outputDir: string, artifacts: PipelineArtifacts): Promise<void> {
  const agentsOutDir = path.join(outputDir, 'agents');
  const schemaOutDir = path.join(outputDir, 'schema');

  await rm(outputDir, { recursive: true, force: true });
  await mkdir(agentsOutDir, { recursive: true });
  await mkdir(schemaOutDir, { recursive: true });

  await writeFile(path.join(outputDir, 'index.js'), artifacts.entryJs, 'utf8');
  await writeFile(path.join(outputDir, 'index.d.ts'), artifacts.entryDts, 'utf8');
  await writeFile(path.join(outputDir, 'agents.json'), formatJson(artifacts.agents), 'utf8');
  await writeFile(path.join(outputDir, 'by-vendor.json'), formatJson(artifacts.byVendor), 'utf8');

  for (const [agentId, record] of Object.entries(artifacts.perAgent)) {
    await writeFile(path.join(agentsOutDir, `${agentId}.json`), formatJson(record), 'utf8');
  }

  for (const [schemaFile, content] of Object.entries(artifacts.schemas)) {
    await writeFile(path.join(schemaOutDir, schemaFile), content, 'utf8');
  }
}

export async function runPipeline(options: PipelineOptions): Promise<PipelineResult> {
  const rootDir = options.rootDir;
  const sourceDir = options.sourceDir ?? (rootDir ? path.join(rootDir, 'agents') : undefined);
  if (!sourceDir) {
    throw new Error('runPipeline requires rootDir or sourceDir');
  }

  const schemaDir = options.schemaDir ?? (rootDir ? path.join(rootDir, 'schema') : REPO_SCHEMA_DIR);
  const iconsDir = rootDir ? path.join(rootDir, 'icons') : undefined;
  const deprecatedDir = rootDir ? path.join(rootDir, 'deprecated') : undefined;
  const outputDir = options.outputDir ?? (rootDir ? path.join(rootDir, 'dist') : undefined);
  const shouldWrite = options.write ?? options.outputDir !== undefined;

  if (shouldWrite && !outputDir) {
    throw new Error('outputDir is required when write is true');
  }

  let agentFiles: string[];
  try {
    agentFiles = await listJsonFiles(sourceDir);
  } catch (error) {
    return {
      ok: false,
      errors: [
        {
          code: 'SOURCE_DIR_ERROR',
          message: `Failed to read source directory "${sourceDir}": ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
      artifacts: null,
    };
  }

  const compiled = await loadSchemas(schemaDir);
  const archived: { ids: Set<string>; errors: PipelineError[] } = deprecatedDir
    ? await loadArchivedIds(deprecatedDir)
    : { ids: new Set<string>(), errors: [] };

  const { records, errors } = await loadAndValidateAgents(sourceDir, agentFiles, compiled.validateAgent, {
    rootDir,
    iconsDir,
    archivedIds: archived.ids,
  });

  const allErrors = [...archived.errors, ...errors];
  if (allErrors.length > 0) {
    return {
      ok: false,
      errors: allErrors,
      artifacts: null,
    };
  }

  const artifacts = buildArtifacts(records, compiled);

  if (shouldWrite && outputDir) {
    await writeArtifacts(outputDir, artifacts);
  }

  return {
    ok: true,
    errors: [],
    artifacts,
  };
}
