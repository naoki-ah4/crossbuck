import * as v from "valibot";

export const pageDataSchema = v.looseObject({
  page: v.string(),
  component: v.string(),
  layout: v.optional(v.string()),
  props: v.record(v.string(), v.unknown()),
  documentProps: v.record(v.string(), v.unknown()),
});

export const readPageData = async (response: Response) => v.parse(pageDataSchema, await response.json());
