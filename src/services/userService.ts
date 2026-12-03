import {
  getRecord,
  getUserData,
  putRecord,
  setUserData,
  STORE_USERS,
  type StoredUserRecord,
} from './databaseService';
import type { UserProfile } from '../shared/types';

export async function getUserProfile(
  userId: string,
  fallbackEmail = '',
  fallbackName = ''
): Promise<UserProfile> {
  if (!userId) {
    throw new Error('Identitas pengguna tidak valid.');
  }

  const existing = await getUserData<UserProfile>(userId, 'profile');
  if (existing && existing.uid === userId) {
    return existing;
  }

  const storedAccount = await getRecord<StoredUserRecord>(STORE_USERS, userId);
  const email = storedAccount?.email || fallbackEmail || '';
  const fullName =
    storedAccount?.username || fallbackName || email.split('@')[0] || 'Pemilik Bisnis';

  const profile: UserProfile = {
    id: 1,
    uid: userId,
    email,
    fullName,
    photoUrl: '',
    preferredLanguage: 'id',
  };

  await setUserData(userId, 'profile', profile);
  return profile;
}

export async function updateUserProfile(
  userId: string,
  patch: Partial<UserProfile>
): Promise<UserProfile> {
  if (!userId) {
    throw new Error('Identitas pengguna tidak valid.');
  }

  const current = await getUserProfile(userId);
  const nextProfile: UserProfile = {
    ...current,
    ...(patch.fullName !== undefined ? { fullName: patch.fullName.trim() } : {}),
    ...(patch.photoUrl !== undefined ? { photoUrl: patch.photoUrl } : {}),
    ...(patch.preferredLanguage !== undefined ? { preferredLanguage: patch.preferredLanguage } : {}),
    uid: userId,
  };

  await setUserData(userId, 'profile', nextProfile);

  if (patch.fullName !== undefined) {
    const account = await getRecord<StoredUserRecord>(STORE_USERS, userId);
    if (account && account.id === userId) {
      await putRecord(STORE_USERS, {
        ...account,
        username: nextProfile.fullName || account.username,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  return nextProfile;
}
