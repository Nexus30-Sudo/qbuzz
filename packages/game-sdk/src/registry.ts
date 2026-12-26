import type { GameDefinition } from './definition.js';

/** In-process registry of game definitions, keyed by type and schema version. */
export class GameRegistry {
  private readonly definitions = new Map<string, GameDefinition<unknown>>();

  register<TConfig>(definition: GameDefinition<TConfig>): this {
    const key = `${definition.type}@${definition.schemaVersion}`;
    if (this.definitions.has(key)) throw new Error(`Game ${key} is already registered`);
    if (definition.outcomeMode === 'assigned-chance' && definition.assignOutcome === undefined) {
      throw new Error(`Chance game ${key} must implement assignOutcome`);
    }
    // Definitions use method syntax, so a typed definition is storable as GameDefinition<unknown>.
    this.definitions.set(key, definition);
    return this;
  }

  get(type: string, schemaVersion: number): GameDefinition<unknown> | undefined {
    return this.definitions.get(`${type}@${schemaVersion}`);
  }

  /** Latest schema version per type. */
  latest(type: string): GameDefinition<unknown> | undefined {
    let found: GameDefinition<unknown> | undefined;
    for (const definition of this.definitions.values()) {
      if (
        definition.type === type &&
        (found === undefined || definition.schemaVersion > found.schemaVersion)
      ) {
        found = definition;
      }
    }
    return found;
  }

  list(): GameDefinition<unknown>[] {
    return [...this.definitions.values()];
  }
}
