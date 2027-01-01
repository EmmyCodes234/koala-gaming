/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as chat from "../chat.js";
import type * as clubs from "../clubs.js";
import type * as crons from "../crons.js";
import type * as donations from "../donations.js";
import type * as games from "../games.js";
import type * as leagues from "../leagues.js";
import type * as lib_guards from "../lib/guards.js";
import type * as passwordResets from "../passwordResets.js";
import type * as push from "../push.js";
import type * as pushNode from "../pushNode.js";
import type * as seeks from "../seeks.js";
import type * as sessions from "../sessions.js";
import type * as tournaments from "../tournaments.js";
import type * as users from "../users.js";
import type * as vegas from "../vegas.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  chat: typeof chat;
  clubs: typeof clubs;
  crons: typeof crons;
  donations: typeof donations;
  games: typeof games;
  leagues: typeof leagues;
  "lib/guards": typeof lib_guards;
  passwordResets: typeof passwordResets;
  push: typeof push;
  pushNode: typeof pushNode;
  seeks: typeof seeks;
  sessions: typeof sessions;
  tournaments: typeof tournaments;
  users: typeof users;
  vegas: typeof vegas;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
