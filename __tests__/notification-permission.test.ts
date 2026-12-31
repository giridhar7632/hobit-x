import * as Notifications from 'expo-notifications';

import {
  areRemindersEnabled,
  decideReminderToggle,
  getNotificationPermission,
  setRemindersEnabled,
} from '@/utils/notifications';

const mockPermissions = Notifications.getPermissionsAsync as jest.Mock;

describe('reminder permission flow', () => {
  it('maps OS permission to a state without prompting', async () => {
    mockPermissions.mockResolvedValueOnce({ status: 'granted', canAskAgain: true });
    expect(await getNotificationPermission()).toBe('granted');
    mockPermissions.mockResolvedValueOnce({ status: 'undetermined', canAskAgain: true });
    expect(await getNotificationPermission()).toBe('undetermined');
    mockPermissions.mockResolvedValueOnce({ status: 'denied', canAskAgain: false });
    expect(await getNotificationPermission()).toBe('blocked');
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('decides what turning a reminder on does', () => {
    expect(decideReminderToggle('granted')).toBe('enable');
    expect(decideReminderToggle('undetermined')).toBe('explain');
    expect(decideReminderToggle('blocked')).toBe('blocked');
  });

  it('stores the app-wide reminder switch, on by default', async () => {
    expect(await areRemindersEnabled()).toBe(true);
    await setRemindersEnabled(false);
    expect(await areRemindersEnabled()).toBe(false);
    await setRemindersEnabled(true);
    expect(await areRemindersEnabled()).toBe(true);
  });
});
