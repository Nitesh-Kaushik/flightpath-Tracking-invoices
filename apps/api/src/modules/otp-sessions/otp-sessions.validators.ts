import { z } from 'zod';

// No request body schemas beyond route params for this module.

export const SubscribeParamsSchema = z.object({ id: z.string() });
