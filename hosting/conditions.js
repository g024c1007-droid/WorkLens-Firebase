import { loadConditions, saveConditions, deleteConditions, errorText } from './client.js';
const form = document.getElementById('conditionsForm');
const message = document.getElementById('saveMessage');
const fields = ['salary','salaryValue','holidays','holidaysValue','location','locationValue','workingHours','workingHoursValue','training','trainingValue','support'];
let busy = false;
function lock(value) {
  busy = value;
  for (const field of form.elements) field.disabled = value;
}
lock(true);
try {
  const saved = await loadConditions();
  if (saved) for (const key of fields) form.elements.namedItem(key).value = saved[key];
} finally { lock(false); }
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const values = Object.fromEntries(fields.map(key => [key, form.elements.namedItem(key).value]));
  lock(true); message.textContent = '保存中…';
  try { await saveConditions(values); message.textContent = '希望条件を保存しました！'; }
  catch (error) { message.textContent = errorText(error); }
  finally { lock(false); }
});
form.addEventListener('reset', async event => {
  event.preventDefault();
  if (busy) return;
  lock(true);
  try {
    await deleteConditions();
    for (const key of fields) {
      const field = form.elements.namedItem(key);
      field.value = field.options ? [...field.options].find(o => o.defaultSelected)?.value || field.options[0].value : field.defaultValue;
    }
    message.textContent = '保存した希望条件を削除し、初期状態に戻しました。';
  } catch (error) { message.textContent = errorText(error); }
  finally { lock(false); }
});
