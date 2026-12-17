try {
  const { requireMember } = await import('./client.js');
  await requireMember();
  await import('./conditions.js');
} catch (error) {
  const main = document.querySelector('main');
  main.replaceChildren();
  const p = document.createElement('p'); p.setAttribute('role','alert');
  p.textContent = '読み込みに失敗しました。ログイン・参加権限・接続を確認し、再読み込みしてください。';
  const a = document.createElement('a'); a.href='auth.html'; a.textContent='アカウントを確認';
  main.append(p,a);
}
