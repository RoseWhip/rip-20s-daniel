// RIP 20s shared guestbook. Keep the existing HTML and CSS unchanged.
// Replace these two values from Supabase Dashboard > Project Settings > API Keys.
const SUPABASE_URL = 'https://blyxzrbgiyismtyvugkn.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_YNuPkljSymPKoX4VMeUXig_6ojPovIV';
const BUCKET = 'birthday-photos';

const form = document.querySelector('#wishForm');
const photoInput = document.querySelector('#photo');
const preview = document.querySelector('#preview');
const uploadEmpty = document.querySelector('#uploadEmpty');
const changePhoto = document.querySelector('#changePhoto');
const statusElement = document.querySelector('#status');
const grid = document.querySelector('#wishes');
const empty = document.querySelector('#empty');
const submitButton = form.querySelector('button[type="submit"]');
let photoBlob = null;
let photoPreviewUrl = null;
let db;
const configured = SUPABASE_URL.includes('https://blyxzrbgiyismtyvugkn.supabase.co') && 
SUPABASE_PUBLISHABLE_KEY.includes('sb_publishable_YNuPkljSymPKoX4VMeUXig_6ojPovIV');

function status(message) { statusElement.textContent = message; }
function resetPreview() {
  if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
  photoPreviewUrl = null; photoBlob = null;
  preview.hidden = true; preview.removeAttribute('src');
  uploadEmpty.hidden = false; changePhoto.hidden = true;
}
function render(wishes) {
  grid.replaceChildren(); empty.hidden = wishes.length > 0;
  for (const wish of wishes) {
    const card = document.createElement('article'); card.className = 'wish';
    if (wish.photo_url) {
      const img = document.createElement('img'); img.src = wish.photo_url;
      img.alt = 'Photo accompanying a birthday wish'; img.loading = 'lazy';
      card.append(img);
    }
    const quote = document.createElement('blockquote'); quote.textContent = `“${wish.message}”`;
    const author = document.createElement('div'); author.className = 'author'; author.textContent = `— ${wish.name}`;
    const relation = document.createElement('div'); relation.className = 'relation'; relation.textContent = wish.relation || '';
    card.append(quote, author, relation); grid.append(card);
  }
}
async function loadWishes() {
  const { data, error } = await db.from('wishes')
    .select('name,relation,message,photo_url,created_at')
    .eq('approved', true).order('created_at', { ascending: true }).limit(200);
  if (error) throw error;
  render(data || []);
}
function compressPhoto(file) {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)) {
      reject(new Error('Choose a JPG, PNG, WEBP or GIF.')); return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('Choose a photo under 5 MB.')); return;
    }
    // Animated GIFs are not recompressed because canvas would discard animation.
    if (file.type === 'image/gif') { resolve(file); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read the image.')); };
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Compression failed.')), 'image/jpeg', .72);
    };
    img.src = url;
  });
}
photoInput.addEventListener('change', async () => {
  resetPreview();
  const file = photoInput.files?.[0]; if (!file) return;
  try {
    photoBlob = await compressPhoto(file);
    photoPreviewUrl = URL.createObjectURL(photoBlob);
    preview.src = photoPreviewUrl; preview.hidden = false;
    uploadEmpty.hidden = true; changePhoto.hidden = false;
    status('Photo ready.');
  } catch (error) { photoInput.value = ''; status(error.message); }
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!db) { status('Add your Supabase URL and publishable key first.'); return; }
  const name = document.querySelector('#name').value.trim();
  const message = document.querySelector('#message').value.trim();
  const relation = document.querySelector('#relation').value.trim();
  if (!name || !message || name.length > 60 || message.length > 2000 || relation.length > 40) {
    status('Please enter a valid name and message.'); return;
  }
  submitButton.disabled = true;
  let photoPath = null;
  try {
    let photoUrl = null;
    if (photoBlob) {
      status('Uploading photo…');
      const extension = photoBlob.type === 'image/gif' ? 'gif' : 'jpg';
      photoPath = `${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await db.storage.from(BUCKET).upload(photoPath, photoBlob, {
        contentType: photoBlob.type, upsert: false, cacheControl: '3600'
      });
      if (uploadError) throw uploadError;
      photoUrl = db.storage.from(BUCKET).getPublicUrl(photoPath).data.publicUrl;
    }
    status('Saving your tribute…');
    const { error: insertError } = await db.from('wishes').insert({
      name, relation: relation || null, message, photo_url: photoUrl
    });
    if (insertError) throw insertError;
    form.reset(); resetPreview();
    status('Mesajul tău a fost trimis! Acesta va apărea după aprobare.');
    
    showToast(
        "MULȚUMIM",
        "Mesajul tău a fost salvat. Va apărea după aprobare"
    );

    // Smooth scroll to the birthday wall
    document.getElementById('wall scroll-reveal').scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'instant'
            : 'smooth',
        block: 'start'
    });



    await loadWishes();
  } catch (error) {
    // The uploaded file may remain orphaned if the database insert fails;
    // delete it from the Supabase dashboard if necessary.
    console.error(error);
    status(`Nu s-a putut salva mesajul: ${error.message || 'Mai încearcă'}`);
  } finally { submitButton.disabled = false; }
});

async function initialize() {
  if (!configured) { status('Setup needed: add your Supabase URL and publishable key in script.js.'); return; }
  try {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
    db = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
    await loadWishes();

    status('Nu este necesară înregistrarea. Mesajul tău va apărea după aprobare.');
  } catch (error) { console.error(error); status('Could not load wishes. Check your Supabase settings and connection.'); }
}
initialize();
// Existing scroll-reveal animation support, if you added the classes previously.
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      entry.target.classList.add('visible'); observer.unobserve(entry.target);
    }
  }, { threshold: .1 });
  document.querySelectorAll('.scroll-reveal').forEach(element => observer.observe(element));
} else document.querySelectorAll('.scroll-reveal').forEach(element => element.classList.add('visible'));

let toastTimeout;

function showToast(title, message) {
    const toast = document.getElementById("toast");

    toast.querySelector(".toast-title").textContent = title;
    toast.querySelector(".toast-message").textContent = message;

    clearTimeout(toastTimeout);

    toast.classList.add("show");

    toastTimeout = setTimeout(() => {
       hideToast();
    }, 4000);
}

function hideToast() {
    const toast = document.getElementById("toast");
    toast.classList.remove("show");
}

