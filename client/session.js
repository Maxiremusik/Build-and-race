import { getPlatformProfile } from '../shared/platform.js';
import { createPlatform } from './platform.js';

export const platformProfile = getPlatformProfile();
export const platform = createPlatform(platformProfile);
