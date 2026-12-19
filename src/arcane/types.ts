import type { operations } from './generated.js';

type Content<T> = T extends { content: infer C } ? C[keyof C] : never;
type SuccessKeys<T> = {
  [K in keyof T]: K extends string | number
    ? `${K}` extends `2${string}` ? K : never
    : never;
}[keyof T];

export type Resp<K extends keyof operations> =
  operations[K] extends { responses: infer R } ? Content<R[SuccessKeys<R>]> : never;

export type Body<K extends keyof operations> =
  operations[K] extends { requestBody?: infer B } ? Content<NonNullable<B>> : never;

export type Query<K extends keyof operations> =
  operations[K] extends { parameters: { query?: infer Q } } ? NonNullable<Q> : never;
