export type ResettableAccount = {
  id: string;
  active: boolean;
  role?: string;
  is_portal_admin?: boolean;
  can_reset_password?: boolean;
  revision?: number;
};

export function resetPasswordErrorMessage(status: number | undefined): string {
  if (status === 422)
    return "Пароль владельца неверен. Введите свой текущий пароль Dashboard ещё раз.";
  if (status === 423)
    return "Сервис входа не подтвердил предыдущий сброс. Обратитесь к администратору сервера.";
  if (status === 429)
    return "Слишком много попыток. Подождите 5 минут перед новым сбросом.";
  if (status === 409)
    return "Данные сотрудника изменились. Обновите список сотрудников перед повтором.";
  if (status === 400 || status === 401 || status === 403)
    return "Не удалось подтвердить пароль владельца или право на сброс. Обновите список сотрудников.";
  return "Не удалось подтвердить сброс. Обновите список сотрудников. Если сброс заблокирован, обратитесь к администратору сервера.";
}

export function canRetryAccountPasswordReset(
  status: number | undefined,
): boolean {
  return status === 422;
}

export function canResetAccountPassword(
  account: ResettableAccount,
  primary: boolean,
): boolean {
  return (
    primary &&
    account.can_reset_password === true &&
    account.active === true &&
    account.is_portal_admin !== true &&
    account.role !== "owner" &&
    Number.isInteger(account.revision) &&
    (account.revision ?? 0) > 0
  );
}

export function resetPasswordResult(
  account: ResettableAccount,
  result: unknown,
): string | null {
  if (!result || typeof result !== "object") return null;
  const value = result as Record<string, unknown>;
  if (
    value.id !== account.id ||
    !Number.isInteger(value.revision) ||
    value.revision !== (account.revision ?? 0) + 1 ||
    typeof value.temporary_password !== "string" ||
    !value.temporary_password
  )
    return null;
  return value.temporary_password;
}
