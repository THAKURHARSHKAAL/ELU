// Google, Facebook and phone login through Firebase, on the web and inside the Android app.
let ready;
// Resolves to { a }, never the bare plugin: Capacitor plugins look like promises, and awaiting one hangs.
export async function plugin(cfg) {
  ready ||= (async () => {
    const [{ initializeApp }, { FirebaseAuthentication }] = await Promise.all([import('firebase/app'), import('@capacitor-firebase/authentication')]);
    initializeApp(cfg);
    return { a: FirebaseAuthentication };
  })();
  return ready;
}
const token = async (auth) => (await auth.getIdToken({ forceRefresh: true })).token;

export async function google(cfg) { const { a } = await plugin(cfg); await a.signInWithGoogle(); return token(a); }
export async function x(cfg) { const { a } = await plugin(cfg); await a.signInWithTwitter(); return token(a); }
export async function email(cfg, address, password, isNew) {
  const { a } = await plugin(cfg), login = { email: address, password };
  if (isNew) { await a.createUserWithEmailAndPassword(login); await a.sendEmailVerification().catch(() => {}); } else await a.signInWithEmailAndPassword(login);
  return token(a);
}
export async function resetPassword(cfg, address) { const { a } = await plugin(cfg); await a.sendPasswordResetEmail({ email: address }); }
export async function facebook(cfg) { const { a } = await plugin(cfg); await a.signInWithFacebook(); return token(a); }

/** Sends the SMS and resolves to a function that takes the code, or to a token if Android verified by itself. */
export async function phone(cfg, phoneNumber) {
  const { a } = await plugin(cfg), { Capacitor } = await import('@capacitor/core');
  const opts = { phoneNumber };
  if (!Capacitor.isNativePlatform()) {
    const { getAuth, RecaptchaVerifier } = await import('firebase/auth');
    const box = document.createElement('div');
    document.body.append(box);
    opts.recaptchaVerifier = new RecaptchaVerifier(getAuth(), box, { size: 'invisible' });
  }
  await a.removeAllListeners();
  return new Promise((resolve, reject) => {
    a.addListener('phoneCodeSent', ({ verificationId }) => resolve({
      confirm: async (verificationCode) => { await a.confirmVerificationCode({ verificationId, verificationCode }); return token(a); },
    }));
    a.addListener('phoneVerificationCompleted', async () => resolve({ token: await token(a) }));
    a.addListener('phoneVerificationFailed', (e) => reject(new Error(e.message)));
    a.signInWithPhoneNumber(opts).catch(reject);
  });
}
export async function signOut() { if (ready) await (await ready).a.signOut().catch(() => {}); }

export function loginError(e) {
  const s = `${e?.code || ''} ${e?.message || ''}`;
  if (/cancel|closed-by-user/i.test(s)) return null;
  if (/invalid-verification-code/i.test(s)) return 'That code is not right. Check the SMS and try again';
  if (/invalid-phone/i.test(s)) return 'Enter the full number with country code, like +91 98765 43210';
  if (/invalid-credential|wrong-password|user-not-found/i.test(s)) return 'Wrong email or password';
  if (/email-already/i.test(s)) return 'This email already has an account. Log in instead';
  if (/weak-password/i.test(s)) return 'Use a password with at least 6 characters';
  if (/invalid-email/i.test(s)) return 'Check the email address';
  if (/account-exists/i.test(s)) return 'You already use this email with another login. Use that one';
  if (/too-many/i.test(s)) return 'Too many tries. Wait a few minutes';
  if (/popup-blocked/i.test(s)) return 'Allow pop-ups for this site and try again';
  return e?.status ? e.message : 'Login didn’t work. Please try again';
}
