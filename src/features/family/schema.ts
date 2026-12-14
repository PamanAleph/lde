import { z } from "zod";

export const familyTokenSchema = z.strictObject({ token: z.string().min(1).max(200) });
