import pkg from '../package.json' with { type: 'json' };

export const VERSION: string = pkg.version;
export const GENERATOR = `my-ai-leaderboard@${VERSION}`;
