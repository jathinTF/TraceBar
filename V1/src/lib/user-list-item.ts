/** Row shape for GET /api/users and user-manage pickers. */
export type UserListItem = {
  id: string;
  username: string | null;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  userType: string;
  isActive?: boolean;
  createdAt?: string;
};
