import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

export function documentClient(maxAttempts?: number) {
  const region = process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "us-east-1";
  return DynamoDBDocumentClient.from(new DynamoDBClient({ region, maxAttempts }), {
    marshallOptions: { removeUndefinedValues: true },
  });
}
