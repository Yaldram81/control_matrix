import { ParseUUIDPipe } from '@nestjs/common';

/** Shared UUID path-parameter pipe. */
export const UuidParam = new ParseUUIDPipe({ version: '4' });
