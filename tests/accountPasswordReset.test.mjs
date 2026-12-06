import assert from "node:assert/strict";
import test from "node:test";
import {
  canResetAccountPassword,
  canRetryAccountPasswordReset,
  resetPasswordErrorMessage,
  resetPasswordResult,
} from "../src/accountPasswordReset.ts";

const account = {
  id: "employee-1",
  email: "employee@example.test",
  display_name: "Тестовый сотрудник",
  active: true,
  role: "employee",
  is_portal_admin: false,
  can_reset_password: true,
  revision: 3,
  sections: ["sales"],
  all_departments: false,
  department_ids: ["venue-1"],
  warehouse_scope_mode: "all",
  warehouse_ids: [],
  deposits_all: false,
  deposits_create: false,
  deposit_grants: [],
};

test("reset action requires explicit capability and eligible current account", () => {
  assert.equal(canResetAccountPassword(account, true), true);
  for (const change of [
    { can_reset_password: undefined },
    { can_reset_password: false },
    { active: false },
    { is_portal_admin: true },
    { role: "owner" },
    { revision: 0 },
    { revision: undefined },
  ]) {
    assert.equal(
      canResetAccountPassword({ ...account, ...change }, true),
      false,
    );
  }
  assert.equal(canResetAccountPassword(account, false), false);
});

test("only a rejected owner password can be retried in the open confirmation", () => {
  assert.equal(canRetryAccountPasswordReset(422), true);
  for (const status of [undefined, 400, 401, 403, 409, 429, 500, 503])
    assert.equal(canRetryAccountPasswordReset(status), false);
});

test("uncertain and reviewed reset outcomes do not invite another reset", () => {
  const uncertain =
    "Не удалось подтвердить сброс. Обновите список сотрудников. Если сброс заблокирован, обратитесь к администратору сервера.";
  assert.equal(resetPasswordErrorMessage(undefined), uncertain);
  assert.equal(resetPasswordErrorMessage(503), uncertain);
  assert.equal(
    resetPasswordErrorMessage(423),
    "Сервис входа не подтвердил предыдущий сброс. Обратитесь к администратору сервера.",
  );
  assert.equal(
    resetPasswordErrorMessage(429),
    "Слишком много попыток. Подождите 5 минут перед новым сбросом.",
  );
});

test("only a matching server result reveals the temporary password", () => {
  assert.equal(
    resetPasswordResult(account, {
      id: account.id,
      revision: 4,
      temporary_password: "temporary secret",
    }),
    "temporary secret",
  );
  for (const result of [
    { id: "other", revision: 4, temporary_password: "secret" },
    { id: account.id, revision: 3, temporary_password: "secret" },
    { id: account.id, revision: 5, temporary_password: "secret" },
    { id: account.id, revision: 4, temporary_password: "" },
    { id: account.id, revision: 4, temporary_password: 123 },
  ])
    assert.equal(resetPasswordResult(account, result), null);
});
