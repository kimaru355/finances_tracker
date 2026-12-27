// The notification in the header: choose a label once, and the next payment to the same shop files itself.
const $ = (id) => document.getElementById(id);

$('choices').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  $('ask-text').textContent = `Filed under ${button.textContent}.`;
  $('label').textContent = button.textContent;
  $('choices').hidden = true;
  $('hint').hidden = true;
  $('next').hidden = false;
});

$('again').addEventListener('click', () => {
  $('ask-text').textContent = 'What was it for? You’ll only be asked once.';
  $('choices').hidden = false;
  $('hint').hidden = false;
  $('next').hidden = true;
  $('choices').querySelector('button').focus();
});
