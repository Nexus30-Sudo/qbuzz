import { prepareTemplateDatabase } from '@qbuzz/db/testing';

export default async function setup(): Promise<void> {
  await prepareTemplateDatabase();
}
