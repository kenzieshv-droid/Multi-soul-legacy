
import './style.css';
import { supabase } from './supabase.js';
import { mountEmberPreview } from './ember-preview.js';

const app = document.querySelector('#app');

// Mobile portrait guard: browsers may not allow forced orientation,
// so the game asks the player to rotate the device instead.
function mountOrientationGuard() {
  if (document.querySelector('#orientationGuard')) return;
  const guard = document.createElement('div');
  guard.id = 'orientationGuard';
  guard.className = 'orientation-guard';
  guard.setAttribute('role', 'status');
  guard.innerHTML = `
    <div class="orientation-card">
      <div class="orientation-icon" aria-hidden="true">⤾</div>
      <p class="orientation-kicker">SOUL LEGACY MULTIVERSE</p>
      <h2>ROTATE YOUR DEVICE</h2>
      <p>Put your phone in landscape mode to enter the world.</p>
      <div class="orientation-hint">LANDSCAPE · 16:9 EXPERIENCE</div>
    </div>
  `;
  document.body.append(guard);
}
mountOrientationGuard();

let destroyEmberPreview = null;

// ========================================
// UTILITIES
// ========================================

function escapeHTML(value) {
return String(value ?? '').replace(/[&<>"']/g, char => ({
'&': '&amp;',
'<': '&lt;',
'>': '&gt;',
'"': '&quot;',
"'": '&#39;'
})[char]);
}

function formatNumber(value) {
return Number(value ?? 0).toLocaleString('id-ID');
}

function formatDate(value) {
if (!value) return 'Unknown';

const date = new Date(value);

if (Number.isNaN(date.getTime())) {
return 'Unknown';
}

return date.toLocaleDateString('id-ID', {
day: '2-digit',
month: 'long',
year: 'numeric'
});
}

function cleanupEmberPreview() {
if (destroyEmberPreview) {
destroyEmberPreview();
destroyEmberPreview = null;
}
}

// ========================================
// HOME PAGE
// ========================================

function showHome() {
cleanupEmberPreview();

app.innerHTML = `
<main class="home-screen">

<header class="topbar">
<div class="brand">
<span class="brand-symbol">✦</span>
<span>SOUL LEGACY</span>
<span class="version">MULTIVERSE PROJECT</span>
</div>
</header>

<section class="hero">
<div class="hero-content">

<div class="eyebrow">
<span></span>
A NEW JOURNEY BEGINS
<span></span>
</div>

<h1>SOUL LEGACY</h1>
<h2>MULTIVERSE</h2>

<p class="description">
One Soul. Infinite Worlds.<br>
Your legacy begins beyond the boundaries of reality.
</p>

<div class="hero-actions">
<button class="primary-button" id="loginBtn">
ENTER THE WORLD
</button>

<button class="secondary-button" id="registerBtn">
CREATE ACCOUNT
</button>
</div>

<div class="world-info">
<div>
<strong>INFINITE</strong>
<span>WORLDS</span>
</div>

<div>
<strong>ONE</strong>
<span>LEGACY</span>
</div>

<div>
<strong>YOUR</strong>
<span>DESTINY</span>
</div>
</div>

</div>
</section>

<footer>
<span>SOUL LEGACY MULTIVERSE</span>
<span>© 2026 KENZIE STUDIOS</span>
</footer>

</main>
`;

document.querySelector('#loginBtn').onclick = () => {
showAccount('login');
};

document.querySelector('#registerBtn').onclick = () => {
showAccount('register');
};
}

// ========================================
// ACCOUNT PAGE
// ========================================

function showAccount(mode, initialMessage = '') {
cleanupEmberPreview();

const isRegister = mode === 'register';

app.innerHTML = `
<main class="account-screen">

<header class="account-header">
<div class="brand">
<span class="brand-symbol">✦</span>
<span>SOUL LEGACY</span>
</div>

<button class="back-button" id="backBtn">
BACK
</button>
</header>

<section class="account-content">

<div class="account-heading">
<div class="account-symbol">✧</div>

<h1>
${isRegister ? 'CREATE ACCOUNT' : 'WELCOME BACK'}
</h1>

<p>
${isRegister
? 'Begin your journey across the multiverse.'
: 'Your legacy is waiting for you.'}
</p>
</div>

<form class="account-card" id="accountForm">

<div class="form-title">
${isRegister ? 'NEW TRAVELER' : 'PLAYER LOGIN'}
</div>

<label for="nickname">NICKNAME</label>

<input
id="nickname"
type="text"
placeholder="Enter your nickname"
minlength="3"
maxlength="20"
autocomplete="username"
required
>

<label for="password">PASSWORD</label>

<input
id="password"
type="password"
placeholder="Enter your password"
minlength="8"
autocomplete="${isRegister ? 'new-password' : 'current-password'}"
required
>

${isRegister ? `
<label for="confirmPassword">
CONFIRM PASSWORD
</label>

<input
id="confirmPassword"
type="password"
placeholder="Repeat your password"
autocomplete="new-password"
required
>
` : ''}

<p class="form-message" id="formMessage">
${escapeHTML(initialMessage)}
</p>

<button
class="primary-button account-submit"
type="submit"
>
${isRegister ? 'CREATE MY ACCOUNT' : 'ENTER THE WORLD'}
</button>

<div class="account-switch">
${isRegister
? 'Already have an account? <button type="button" id="switchBtn">Login</button>'
: 'New to this world? <button type="button" id="switchBtn">Register</button>'}
</div>

</form>

<p class="account-note">
ONE NICKNAME. ONE PLAYER. ONE LEGACY.
</p>

</section>
</main>
`;

document.querySelector('#backBtn').onclick = showHome;

document.querySelector('#switchBtn').onclick = () => {
showAccount(isRegister ? 'login' : 'register');
};

document.querySelector('#accountForm').onsubmit = async (event) => {
event.preventDefault();

const nickname =
document.querySelector('#nickname').value.trim();

const password =
document.querySelector('#password').value;

const message =
document.querySelector('#formMessage');

const submitButton = document.querySelector(
'#accountForm button[type="submit"]'
);

const validNickname =
/^[A-Za-z0-9_]+(?: [A-Za-z0-9_]+)*$/.test(nickname) &&
nickname.length >= 3 &&
nickname.length <= 20;

if (!validNickname) {
message.textContent =
'Nickname must be 3-20 characters. Only letters, numbers, spaces and underscores are allowed.';
return;
}

if (password.length < 8) {
message.textContent =
'Password must contain at least 8 characters.';
return;
}

if (isRegister) {
const confirmPassword =
document.querySelector('#confirmPassword').value;

if (password !== confirmPassword) {
message.textContent = 'Passwords do not match.';
return;
}
}

submitButton.disabled = true;
message.textContent = 'Connecting to account service...';

try {

// REGISTER
if (isRegister) {
const { data, error } =
await supabase.functions.invoke(
'slm-register',
{
body: {
nickname,
password
}
}
);

if (error) {
let detail = error.message;

try {
const result = await error.context.json();

if (result.error) {
detail = result.error;
}
} catch {}

throw new Error(detail);
}

if (!data?.success) {
throw new Error(
data?.error || 'Registration failed.'
);
}

showAccount(
'login',
'Account created successfully! You can now log in.'
);

return;
}

// LOGIN
const { data, error } =
await supabase.functions.invoke(
'slm-login',
{
body: {
nickname,
password
}
}
);

if (error) {
let detail = error.message;

try {
const result = await error.context.json();

if (result.error) {
detail = result.error;
}
} catch {}

throw new Error(detail);
}

if (
!data?.session?.access_token ||
!data?.session?.refresh_token
) {
throw new Error('Login session not returned.');
}

const { error: sessionError } =
await supabase.auth.setSession({
access_token: data.session.access_token,
refresh_token: data.session.refresh_token
});

if (sessionError) {
throw sessionError;
}

await showPlayerHome(
data.user?.nickname || nickname
);

} catch (error) {
message.textContent =
error.message || 'Something went wrong. Please try again.';

submitButton.disabled = false;
}
};
}

// ========================================
// CHARACTER COLLECTION
// ========================================

function renderCharacters(characters) {
  if (!characters?.length) {
    return '<p class="empty-state">No characters found.</p>';
  }

  const displayName = name => {
    const normalized = String(name || '').trim().toLowerCase();
    return normalized === 'ember lyn' ? 'Triple Swordsman' : name;
  };

  return `
    <div class="character-grid">
      ${characters.map(character => `
        <article class="character-entry">
          <div class="character-art-placeholder" aria-hidden="true">✦</div>
          <div class="character-info">
            <div class="character-name">${escapeHTML(displayName(character.name))}</div>
            <div class="character-rarity">${escapeHTML(character.rarity || 'Unknown rarity')}</div>
            <div class="character-tags">
              <span>${escapeHTML(character.element || 'Unknown')}</span>
              <span>${escapeHTML(character.role || 'Unknown')}</span>
            </div>
            <div class="character-level">LV. ${formatNumber(character.level)}</div>
          </div>
        </article>
      `).join('')}
    </div>
  `;
}

// ========================================
// EMBER LYN ANIMATION
// ========================================

function startEmberPreview() {
const container =
document.querySelector('#emberPreview');

if (!container) return;

try {
cleanupEmberPreview();

destroyEmberPreview =
mountEmberPreview(container);

} catch (error) {
console.error('Ember preview error:', error);

container.innerHTML = `
<p style="text-align:center;color:#ff7777;padding:20px;">
Unable to load character animation.
Check the sprite file and preview.
</p>
`;
}
}

// ========================================
// PLAYER DASHBOARD
// ========================================

async function showPlayerHome(nickname) {
cleanupEmberPreview();

app.innerHTML = `
<main class="account-screen player-screen">
  <header class="account-header player-topbar">
    <div class="brand"><span class="brand-symbol">✦</span><span>SOUL LEGACY</span><span class="version">MULTIVERSE</span></div>
    <div class="topbar-status">WORLD LINK <strong>ONLINE</strong></div>
    <button class="fullscreen-button" id="fullscreenBtn" type="button" aria-label="Enter fullscreen">⛶ <span>FULLSCREEN</span></button>
    <button class="back-button" id="logoutBtn" type="button">LOG OUT</button>
  </header>
  <section class="account-content player-content">
    <div class="account-heading player-welcome">
      <div class="account-symbol">✧</div>
      <div><p class="welcome-kicker">WELCOME BACK, TRAVELER</p><h1>${escapeHTML(nickname)}</h1><p>Your legacy has begun. The multiverse awaits.</p></div>
    </div>
    <div class="account-card player-card" id="playerCard">
      <div class="loading-panel"><div class="loading-orb">✦</div><div class="form-title">SYNCHRONIZING PLAYER DATA</div><p>Connecting to the multiverse...</p></div>
    </div>
  </section>
</main>
`;

document.querySelector('#fullscreenBtn').onclick = async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.();
      try { await screen.orientation?.lock?.('landscape'); } catch { /* Browser may not support orientation lock. */ }
    } else {
      await document.exitFullscreen?.();
    }
  } catch (error) {
    console.info('Fullscreen is not available in this browser:', error);
  }
};

document.querySelector('#logoutBtn').onclick = async () => {
cleanupEmberPreview();

const { error } = await supabase.auth.signOut();

if (error) {
alert('Logout failed. Please try again.');
return;
}

showHome();
};

try {

// VERIFY AUTHENTICATED USER
const { data: userData, error: userError } =
await supabase.auth.getUser();

if (userError || !userData.user) {
throw new Error('Unable to verify player account.');
}

const userId = userData.user.id;

// LOAD PLAYER PROFILE
const { data: profile, error: profileError } =
await supabase
.from('player_profiles')
.select(`
nickname,
player_id,
created_at,
starter_claimed_at
`)
.eq('user_id', userId)
.single();

if (profileError) {
throw profileError;
}

// LOAD PLAYER PROGRESSION
const { data: progress, error: progressError } =
await supabase
.from('player_progress')
.select(`
level,
exp,
gold,
gems,
stamina,
max_stamina,
player_rank,
chapter
`)
.eq('user_id', userId)
.single();

if (progressError) {
throw progressError;
}

if (!profile || !progress) {
throw new Error('Player data is incomplete.');
}

// LOAD OWNED CHARACTERS
const { data: ownedCharacters, error: charactersError } =
await supabase
.from('player_characters')
.select(`
instance_id,
level,
game_characters (
character_id,
name,
rarity,
element,
role
)
`)
.eq('user_id', userId);

if (charactersError) {
throw charactersError;
}

const characters = (ownedCharacters || [])
.filter(item => item.game_characters)
.map(item => ({
...item.game_characters,
level: item.level
}));

const card = document.querySelector('#playerCard');

if (!card) return;

// DISPLAY PLAYER DATA
card.innerHTML = `
  <div class="dashboard-section-title">
    <span class="section-glyph">✧</span>
    <div><span class="section-kicker">PLAYER OVERVIEW</span><h2>ADVENTURER RECORD</h2></div>
    <span class="online-indicator">CONNECTED</span>
  </div>
  <div class="dashboard-grid">
    <section class="dashboard-panel profile-panel">
      <div class="panel-label">PLAYER PROFILE</div>
      <div class="profile-name">${escapeHTML(profile.nickname)}</div>
      <div class="data-line"><span>PLAYER ID</span><strong>${escapeHTML(profile.player_id)}</strong></div>
      <div class="data-line"><span>ACCOUNT STATUS</span><strong class="status-online">CONNECTED</strong></div>
      <div class="data-line"><span>CREATED</span><strong>${escapeHTML(formatDate(profile.created_at))}</strong></div>
    </section>
    <section class="dashboard-panel progression-panel">
      <div class="panel-label">PLAYER PROGRESSION</div>
      <div class="level-display"><span>LEVEL</span><strong>${formatNumber(progress.level)}</strong></div>
      <div class="data-line"><span>EXPERIENCE</span><strong>${formatNumber(progress.exp)} EXP</strong></div>
      <div class="data-line"><span>RANK</span><strong>${escapeHTML(progress.player_rank)}</strong></div>
      <div class="data-line"><span>CHAPTER</span><strong>${formatNumber(progress.chapter)}</strong></div>
    </section>
    <section class="dashboard-panel currency-panel">
      <div class="panel-label">RESOURCES</div>
      <div class="resource-row"><span class="resource-icon gold-icon">◆</span><div><small>GOLD</small><strong>${formatNumber(progress.gold)}</strong></div></div>
      <div class="resource-row"><span class="resource-icon gem-icon">✧</span><div><small>GEMS</small><strong>${formatNumber(progress.gems)}</strong></div></div>
      <div class="resource-row"><span class="resource-icon stamina-icon">⚡</span><div><small>STAMINA</small><strong>${formatNumber(progress.stamina)} / ${formatNumber(progress.max_stamina)}</strong></div></div>
    </section>
    <section class="dashboard-panel summon-panel" id="starterSection"></section>
    <section class="dashboard-panel preview-panel">
      <div class="panel-label">HERO PREVIEW</div>
      <div id="emberPreview" class="ember-preview"></div>
      <p class="preview-caption">TRIPLE SWORDSMAN · CHARACTER PREVIEW</p>
      <p class="preview-note">Sprite art will use the current preview asset until the dedicated Triple Swordsman sprite sheet is added.</p>
    </section>
    <section class="dashboard-panel collection-panel" id="collectionSection"></section>
  </div>
`;

// START PHASER PREVIEW
startEmberPreview();

const starterSection =
document.querySelector('#starterSection');

const collectionSection =
document.querySelector('#collectionSection');

// ========================================
// STARTER NOT CLAIMED
// ========================================

if (!profile.starter_claimed_at) {

starterSection.innerHTML = `
<div class="form-title">
STARTER SUMMON
</div>

<p>
Your journey begins with five random characters.
</p>

<p>
You can claim your starter characters only once.
</p>

<button
class="primary-button"
id="starterSummonBtn"
type="button"
>
SUMMON 5 CHARACTERS
</button>

<p class="form-message" id="summonMessage"></p>
`;

document.querySelector('#starterSummonBtn').onclick =
async () => {

const button =
document.querySelector('#starterSummonBtn');

const message =
document.querySelector('#summonMessage');

button.disabled = true;
button.textContent = 'SUMMONING...';

message.textContent =
'Connecting to summoning engine...';

try {

// CALL DATABASE FUNCTION
const { data, error } =
await supabase.rpc(
'claim_starter_characters'
);

if (error) throw error;

if (
!data?.success ||
!data?.characters ||
data.characters.length !== 5
) {
throw new Error(
'Invalid summoning response.'
);
}

// RELOAD DASHBOARD AND COLLECTION
await showPlayerHome(profile.nickname);

} catch (error) {

message.textContent =
error.message ||
'Summoning failed. Please try again.';

button.disabled = false;
button.textContent = 'SUMMON 5 CHARACTERS';

}
};

} else {

// STARTER ALREADY CLAIMED
starterSection.innerHTML = `
<div class="form-title">
STARTER SUMMON
</div>

<p>
Starter claim completed:
${escapeHTML(formatDate(profile.starter_claimed_at))}
</p>

<p>
Your starter characters are permanently recorded.
</p>
`;

}

// ========================================
// CHARACTER COLLECTION
// ========================================

collectionSection.innerHTML = `
<div class="form-title">
CHARACTER COLLECTION
</div>

<p>
Total characters owned:
${formatNumber(characters.length)}
</p>

${renderCharacters(characters)}
`;

} catch (error) {

cleanupEmberPreview();

const card = document.querySelector('#playerCard');

if (card) {
card.innerHTML = `
<div class="form-title">
PLAYER DATA ERROR
</div>

<p>
Unable to load player data.
</p>

<p>
${escapeHTML(error.message)}
</p>

<p>
Please refresh the page and try again.
</p>
`;
}

}
}

// ========================================
// APPLICATION START
// ========================================

async function startApp() {

showHome();

const { data, error } =
await supabase.auth.getSession();

if (error || !data.session) {
return;
}

const nickname =
data.session.user.user_metadata?.nickname;

if (nickname) {
await showPlayerHome(nickname);
}

}

startApp();

