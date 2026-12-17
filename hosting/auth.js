import { auth, login, register, logout, resetPassword, errorText } from './client.js';
const form = document.getElementById('authForm');
const message = document.getElementById('authMessage');
const email = document.getElementById('email');
const password = document.getElementById('password');
async function status() {
  const user = auth.currentUser;
  const token = user ? await user.getIdTokenResult(true) : null;
  document.getElementById('accountStatus').textContent = user
    ? `${user.email} / ${token.claims.member === true ? '参加承認済み' : '参加承認待ち'} / UID: ${user.uid}`
    : 'ログインしていません。';
  return token?.claims.member === true;
}
async function run(action) {
  for (const button of document.querySelectorAll('button')) button.disabled = true;
  message.textContent = '';
  try { await action(); await status(); }
  catch (error) { message.textContent = errorText(error); }
  finally { for (const button of document.querySelectorAll('button')) button.disabled = false; }
}
form.addEventListener('submit', event => {
  event.preventDefault();
  run(async () => {
    await login(email.value, password.value);
    password.value = '';
    if (await status()) location.assign('/index.html');
  });
});
document.getElementById('register').onclick = () => run(async () => {
  if (!email.reportValidity()) return;
  const name = document.getElementById('displayName').value.trim();
  if (!name || password.value.length < 6) { message.textContent = '表示名と6文字以上のパスワードを入力してください。'; return; }
  await register(email.value, password.value, name);
  password.value = '';
  message.textContent = '登録しました。表示されたUIDを管理者に伝え、参加承認を依頼してください。';
});
document.getElementById('logout').onclick = () => run(async () => { await logout(); password.value = ''; });
document.getElementById('refresh').onclick = () => run(async () => { if (await status()) location.assign('/index.html'); });
document.getElementById('resetPassword').onclick = () => run(async () => {
  if (!email.reportValidity()) return;
  await resetPassword(email.value);
  message.textContent = '再設定を受け付けました。登録済みの場合はメールを確認してください。';
});
await status();
