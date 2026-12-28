import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { config } from './config.js';

const { url, key, secret } = config.livekit;
export const voiceEnabled = !!(url && key && secret);
const svc = voiceEnabled ? new RoomServiceClient(url.replace(/^ws/, 'http'), key, secret) : null;
const name = (roomId) => `room-${roomId}`;

/** Tokens never allow speaking. The microphone is granted live, only while the user holds a seat. */
export async function voiceToken(roomId, user) {
  if (!voiceEnabled) return null;
  const t = new AccessToken(key, secret, { identity: String(user.id), name: user.name, ttl: '2m' });
  t.addGrant({ room: name(roomId), roomJoin: true, canPublish: false, canPublishData: false, canSubscribe: true });
  return { url, token: await t.toJwt() };
}

export async function setSpeaker(roomId, userId, canPublish) {
  // Fails harmlessly when the person has not connected to audio yet: the app sends voice:ready once it has.
  await svc?.updateParticipant(name(roomId), String(userId), {
    permission: { canSubscribe: true, canPublish, canPublishData: false },
  }).catch(() => {});
}

export async function dropFromVoice(roomId, userId) {
  await svc?.removeParticipant(name(roomId), String(userId)).catch(() => {});
}
