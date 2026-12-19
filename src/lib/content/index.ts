import { randomUUID } from "node:crypto";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { extensionForType, type MediaSlot, COPY_FIELDS, copyFromItem, emptySiteCopy, type SiteCopy } from "./copy";
import { documentClient } from "../aws/clients";
import { DynamoDBDocumentClient, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { tableNameFromEnv } from "../data/repository";
type CheckTarget = "race" | "candidate"; type RecordCheck = { targetType: CheckTarget; targetId: string; checkedAt: string; note: string | null; by: string; };
export function parseCheckTarget(value: unknown): CheckTarget | null { if (value === "race" || value === "candidate") return value; return null; }
export function parseCheckId(value: unknown): string | null { if (typeof value !== "string") return null; const text = value.trim(); if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,80}$/.test(text)) return null; return text; }
export function parseCheckNote(value: unknown): string | null { if (value == null || value === "") return null; if (typeof value !== "string") return null; const text = value.trim(); if (!text || text.length > 280) return null; return text; }
function checkPartition(targetType: CheckTarget, targetId: string): string { return `CHECK#${targetType}#${targetId}`; }
export const FEATURE_STATUSES = ["working", "demo", "awaiting content", "planned"] as const; type FeatureStatus = (typeof FEATURE_STATUSES)[number]; type FeatureRecord = { id: string; name: string; status: FeatureStatus; note: string; };

export const FEATURES: readonly FeatureRecord[] = [ { id: "form2", name: "FEC Form 2 names and filings", status: "working", note: "OpenFEC ingest about every 6 hours." },
  { id: "contests", name: "House and Senate contest list", status: "working", note: "Even-year structure plus stored filings." }, { id: "zip", name: "ZIP to House district", status: "working", note: "Census. Not a full ballot." }, { id: "map", name: "District shapes", status: "working", note: "Census 120th districts, January 1, 2026." },
  { id: "finance", name: "Fundraising totals", status: "working", note: "OpenFEC candidate totals and Schedule E aggregates. Not added together." }, { id: "accounts", name: "Sign-in and saved follows", status: "working", note: "Cognito and candate-voter-users. Email delivery is planned." },
  { id: "measures", name: "Ballot measures", status: "demo", note: "Sample layout. Not a certified question." }, { id: "polls", name: "Polls", status: "demo", note: "No pollster feed." },
  { id: "news", name: "News", status: "demo", note: "Sample cards." }, { id: "photos", name: "Photos, biography, and issues", status: "awaiting content", note: "Not invented. Admin can upload approved images and copy." },
  { id: "legal", name: "Ownership, funding, and affiliations", status: "awaiting content", note: "Shown only after an admin saves approved text." }, { id: "ballot", name: "Ballot qualification", status: "planned", note: "A filing is not a place on the ballot." },
  { id: "local", name: "State, county, city, judicial, and school", status: "awaiting content", note: "Kentucky templates only. elect.ky.gov returned HTTP 403, so no names were copied." }, ];
export function mediaBucketName(env: Record<string, string | undefined> = process.env): string | null { const name = env.CANDATE_MEDIA_BUCKET?.trim() ?? ""; return name || null; }
export function brandObjectKey(slot: MediaSlot, contentType: string): string | null { const ext = extensionForType(contentType); if (!ext) return null; return `brand/${slot}/${randomUUID()}.${ext}`; }
let mediaClient: S3Client | null = null;
function s3(): S3Client { if (!mediaClient) { const region = process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "us-east-1"; mediaClient = new S3Client({ region }); } return mediaClient; }
export async function presignBrandUpload(input: { bucket: string; key: string; contentType: string; }): Promise<string> { const command = new PutObjectCommand({ Bucket: input.bucket, Key: input.key, ContentType: input.contentType }); return getSignedUrl(s3(), command, { expiresIn: 120 }); }

export async function readBrandObject(bucket: string, key: string): Promise<{ body: Uint8Array; contentType: string } | null> { const result = await s3().send(new GetObjectCommand({ Bucket: bucket, Key: key })); if (!result.Body) return null; const bytes = await result.Body.transformToByteArray();
  return { body: bytes, contentType: result.ContentType ?? "application/octet-stream" }; }
const CONTENT_PK = "CONTENT#site"; const CONTENT_SK = "META";
let cached: DynamoDBDocumentClient | null = null;
function client(): DynamoDBDocumentClient { if (cached) return cached; cached = documentClient(); return cached; }
export async function getSiteCopy(): Promise<SiteCopy> { const result = await client().send(new GetCommand({ TableName: tableNameFromEnv(), Key: { pk: CONTENT_PK, sk: CONTENT_SK } })); return copyFromItem(result.Item ?? null); }

export async function saveSiteCopy(copy: SiteCopy): Promise<void> { const item: Record<string, unknown> = { pk: CONTENT_PK, sk: CONTENT_SK, entityType: "site-copy", updatedAt: copy.updatedAt, updatedBy: copy.updatedBy, logoKey: copy.logoKey, heroKey: copy.heroKey, founderKey: copy.founderKey };
  for (const field of COPY_FIELDS) item[field] = copy[field]; await client().send(new PutCommand({ TableName: tableNameFromEnv(), Item: item })); }
export async function loadSiteCopy(): Promise<SiteCopy> { try { return await getSiteCopy(); } catch (error) { console.error("site copy read failed:", error instanceof Error ? error.name : "Error"); return emptySiteCopy(); } }

export async function addCheck(check: RecordCheck): Promise<void> { await client().send(new PutCommand({ TableName: tableNameFromEnv(), Item: { pk: checkPartition(check.targetType, check.targetId), sk: check.checkedAt, entityType: "record-check", targetType: check.targetType, targetId: check.targetId,
        checkedAt: check.checkedAt, note: check.note, by: check.by } })); }
