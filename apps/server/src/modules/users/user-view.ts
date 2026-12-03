import type { UserView } from '@playground/shared';
import type { User } from '../../db/schema';

export const toUserView = (u: User): UserView => ({
  id: u.id,
  email: u.email,
  displayName: u.displayName,
  locale: u.locale,
  createdAt: u.createdAt.toISOString(),
});
