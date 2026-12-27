import { AmplifyStore } from './amplifyStore';
import { DeviceStore } from './deviceStore';
import type { Store } from './types';

const url = import.meta.env.AMPLIFY_BACKEND_URL as string, key = import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY as string;
export const hasBackend = !!url && !!key;
const device = new DeviceStore(), cloud: Store = hasBackend ? new AmplifyStore(url, key) : device;
const MODE = 'blue-gate:trying';
export const trying = () => !hasBackend || localStorage.getItem(MODE) === '1';
export const setTrying = (on: boolean) => { if (on) localStorage.setItem(MODE, '1'); else localStorage.removeItem(MODE); };
/** The owner's side: their account, or this device while they are only trying it out. */
export const store = (): Store => (trying() ? device : cloud);
/** Links made while trying start with "t." and only open on the device that made them. */
export const walkStore = (secret: string): Store => (secret.startsWith('t.') ? device : cloud);
export const linkFor = (secret: string) => `${location.origin}${location.pathname}#/w/${trying() ? 't.' : ''}${secret}`;
