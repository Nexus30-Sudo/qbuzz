import { prepareTemplateDatabase } from '../src/testing/database.js';

export default async function setup(): Promise<void> {
  await prepareTemplateDatabase();
}
