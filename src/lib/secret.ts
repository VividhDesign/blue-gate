const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
/** 144 random bits. Whoever holds this can take the walk, so it is never guessable and never stored on the server. */
export const newSecret = () => b64(crypto.getRandomValues(new Uint8Array(18)));
export const sha256 = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, '0')).join('');
