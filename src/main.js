import './style.css';
import { supabase } from './supabase.js';
import { mountEmberPreview, mountEmberIdleSprites } from './ember-preview.js';

const app = document.querySelector('#app');
const orientationGuard = document.createElement('div');
orientationGuard.className = 'orientation-guard';
orientationGuard.innerHTML = '<div><b>⤾</b><p>ROTATE YOUR DEVICE</p><small>LANDSCAPE MODE REQUIRED</small></div>' ;
document.body.append(orientationGuard);
let destroyEmberPreview = null;
let waveTimer = null;
let attackTimer = null;
let attackIndex = 0;
let waveRewardBusy = false;
let gameState = { wave: 1, best: 1, paused: false, auto: true, speed: 1, profile: null, progress: null, characters: [] };

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = value => Number(value ?? 0).toLocaleString('id-ID');
const date = value => value ? new Date(value).toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'}) : '—';
function cleanup() { if (waveTimer) { clearInterval(waveTimer); waveTimer = null; } if (attackTimer) { clearInterval(attackTimer); attackTimer = null; } if (destroyEmberPreview) { destroyEmberPreview(); destroyEmberPreview = null; } }

function showHome() {
  cleanup();
  app.innerHTML = `<main class="login-world"><div class="login-brand">✦ SOUL LEGACY <small>MULTIVERSE</small></div><section class="login-box"><div class="login-emblem">✧</div><p class="eyebrow">INFINITE WAVE ADVENTURE</p><h1>SOUL LEGACY</h1><p class="login-copy">Bangun timmu. Hadapi gelombang tanpa akhir.</p><div class="login-actions"><button class="pixel-btn gold" id="registerBtn">CREATE ACCOUNT</button><button class="pixel-btn violet" id="loginBtn">LOG IN</button></div><p class="login-foot">ONE SOUL · INFINITE WORLDS</p></section></main>`;
  document.querySelector('#registerBtn').onclick = () => showAccount('register');
  document.querySelector('#loginBtn').onclick = () => showAccount('login');
}

function showAccount(mode, note = '') {
  cleanup();
  const register = mode === 'register';
  app.innerHTML = `<main class="account-world"><button class="pixel-btn small back" id="backBtn">← BACK</button><form class="account-box" id="accountForm"><div class="login-emblem">✦</div><p class="eyebrow">SOUL LEGACY MULTIVERSE</p><h1>${register?'CREATE PLAYER':'WELCOME BACK'}</h1><label>NICKNAME<input id="nickname" minlength="3" maxlength="20" autocomplete="username" required placeholder="Your nickname"></label><label>PASSWORD<input id="password" type="password" minlength="8" autocomplete="${register?'new-password':'current-password'}" required placeholder="At least 8 characters"></label>${register?'<label>CONFIRM PASSWORD<input id="confirmPassword" type="password" minlength="8" autocomplete="new-password" required placeholder="Repeat password"></label>':''}<p class="form-message" id="formMessage">${esc(note)}</p><button class="pixel-btn gold submit" type="submit">${register?'CREATE & PLAY':'ENTER GAME'}</button><button class="text-switch" type="button" id="switchBtn">${register?'Already have an account? Log in':'New player? Create account'}</button></form></main>`;
  document.querySelector('#backBtn').onclick = showHome;
  document.querySelector('#switchBtn').onclick = () => showAccount(register?'login':'register');
  document.querySelector('#accountForm').onsubmit = async event => {
    event.preventDefault();
    const nickname = document.querySelector('#nickname').value.trim();
    const password = document.querySelector('#password').value;
    const message = document.querySelector('#formMessage');
    const button = document.querySelector('.submit');
    if (!/^[A-Za-z0-9_]+(?: [A-Za-z0-9_]+)*$/.test(nickname) || nickname.length < 3 || nickname.length > 20) { message.textContent='Nickname harus 3–20 karakter; gunakan huruf, angka, spasi, atau underscore.'; return; }
    if (password.length < 8) { message.textContent='Password minimal 8 karakter.'; return; }
    if (register && password !== document.querySelector('#confirmPassword').value) { message.textContent='Konfirmasi password tidak sama.'; return; }
    button.disabled = true; message.textContent = register ? 'Membuat akun dan menyiapkan arena...' : 'Menghubungkan akun...';
    try {
      if (register) {
        const {data,error} = await supabase.functions.invoke('slm-register',{body:{nickname,password}});
        if (error) { let detail=error.message; try { const result=await error.context.json(); if(result.error) detail=result.error; } catch {} throw new Error(detail); }
        if (!data?.success) throw new Error(data?.error || 'Registrasi gagal.');
      }
      // Sign in after registration so a new player enters the game immediately.
      const {data,error} = await supabase.functions.invoke('slm-login',{body:{nickname,password}});
      if (error) { let detail=error.message; try { const result=await error.context.json(); if(result.error) detail=result.error; } catch {} throw new Error(detail); }
      if (!data?.session?.access_token || !data?.session?.refresh_token) throw new Error(register ? 'Akun dibuat, tetapi login otomatis gagal. Silakan login.' : 'Sesi login tidak diterima.');
      const {error:sessionError} = await supabase.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
      if (sessionError) throw sessionError;
      await showGame(data.user?.nickname || nickname);
    } catch (error) {
      message.textContent = error.message || 'Terjadi kesalahan. Coba lagi.';
      button.disabled = false;
      if (register && /login otomatis gagal/i.test(message.textContent)) {
        const retry = document.createElement('button'); retry.type='button'; retry.className='text-switch'; retry.textContent='Akun sudah dibuat — lanjut login'; retry.onclick=()=>showAccount('login', 'Akun berhasil dibuat. Silakan login.'); message.after(retry);
      }
    }
  };
}

function isEmberLyn(character) { const name=String(character?.name || '').trim().toLowerCase(); return name==='ember lyn' || name==='ember-lyn' || name==='triple swordsman'; }
function characterName(character) { return isEmberLyn(character) ? 'Ember Lyn' : String(character?.name || 'Unknown Hero'); }
function avatarMarkup(character,index) { if (isEmberLyn(character)) return `<div class="unit-avatar ember-avatar tone-${index%6}" data-ember-idle aria-label="Ember Lyn animated idle"></div>`; const symbols=['⚔','✦','☄','❖','♜','❄','♛','◈','✧']; return `<div class="unit-avatar tone-${index%6}"><span>${symbols[index%symbols.length]}</span></div>`; }
function renderParty(characters) {
  const team=(characters||[]).slice(0,4);
  if(!team.length) return '<div class="empty-party">Starter summon untuk mendapatkan anggota tim.</div>';
  return team.map((c,i)=>`<article class="party-card" data-hero="${i}">${avatarMarkup(c,i)}<div class="party-meta"><b>${esc(characterName(c))}</b><small>LV ${num(c.level)} · ${esc(c.rarity||'HERO')}</small><div class="hp-track"><i style="width:${Math.max(28,94-i*9)}%"></i></div></div></article>`).join('');
}
function renderRoster(characters) { return characters.length ? `<div class="roster-grid">${characters.map((c,i)=>`<article class="roster-card">${avatarMarkup(c,i)}<div><b>${esc(characterName(c))}</b><small>${esc(c.element||'Unknown')} · ${esc(c.role||'Adventurer')}</small><small>LEVEL ${num(c.level)} · ${esc(c.rarity||'—')}</small></div></article>`).join('')}</div>` : '<p class="empty-party">Belum ada karakter. Klaim starter summon terlebih dahulu.</p>'; }

function openPanel(title, body) {
  closePanel();
  const layer=document.createElement('div'); layer.className='modal-layer'; layer.id='gameModal';
  layer.innerHTML=`<section class="game-modal"><header><b>${esc(title)}</b><button class="pixel-btn close-modal" id="closeModal">✕</button></header><div class="modal-content">${body}</div></section>`;
  document.body.append(layer); mountEmberIdleSprites(layer); document.querySelector('#closeModal').onclick=closePanel;
  layer.addEventListener('click',e=>{if(e.target===layer) closePanel();});
}
function closePanel(){document.querySelector('#gameModal')?.remove(); if(destroyEmberPreview){destroyEmberPreview();destroyEmberPreview=null;}}

function showGame(nickname) {
  cleanup();
  app.innerHTML=`<main class="game-screen" id="gameScreen">
    <header class="game-top"><div class="brand-mini"><span>✦</span><b>SOUL LEGACY</b><small>MULTIVERSE</small></div><div class="player-level"><b>LV <strong id="levelValue">1</strong></b><span><i id="xpBar"></i></span><small id="xpText">0 EXP</small></div><div class="wave-box"><b>WAVE <strong id="waveValue">1</strong></b><small id="waveBest">BEST 1 · INFINITE FRONTIER</small></div><div class="currencies"><span>◆ <b id="goldValue">0</b></span><span>✧ <b id="gemValue">0</b></span></div><button class="pixel-btn tiny" id="fullscreenBtn">⛶</button><button class="pixel-btn tiny logout" id="logoutBtn">↪</button></header>
    <nav class="side-nav"><button class="nav-btn active" data-panel="PLAY">⚔<small>PLAY</small></button><button class="nav-btn" data-panel="HEROES">♟<small>HEROES</small></button><button class="nav-btn" data-panel="BAG">▣<small>BAG</small></button><button class="nav-btn" data-panel="PETS">卵<small>PETS</small></button><button class="nav-btn" data-panel="GUILD">⚑<small>GUILD</small></button><button class="nav-btn" data-panel="MORE">•••<small>MORE</small></button><button class="nav-btn shop" data-panel="SHOP">◆<small>SHOP</small></button></nav>
    <section class="arena" id="arena"><div class="arena-sky"><div class="moon"></div><div class="distant-tower t1"></div><div class="distant-tower t2"></div><div class="distant-tower t3"></div></div><div class="arena-info"><b id="arenaTitle">INFINITE WAVE</b><small id="arenaSubtitle">Defeat enemies to reach the next wave.</small></div><div class="battle-controls"><button class="pixel-btn violet" id="pauseBtn">Ⅱ PAUSE</button><button class="pixel-btn blue" id="speedBtn">» 1×</button><button class="pixel-btn green" id="autoBtn">AUTO: ON</button></div><div class="battle-ground"><div class="team-line" id="teamLine"></div><div class="enemy-line" id="enemyLine"><div class="enemy-unit enemy-0"><span>☠</span><b>SHADOW WRAITH</b><small>WAVE 1</small></div><div class="enemy-unit enemy-1"><span>♜</span><b>ONYX KNIGHT</b><small>ENEMY</small></div><div class="enemy-unit enemy-2"><span>✹</span><b>VOID BEAST</b><small>ENEMY</small></div></div><div class="battle-flash" id="battleFlash">✦</div></div><div class="battle-status"><span id="battleStatus">YOUR TEAM IS READY</span><span id="waveProgress">0 / 100</span></div></section>
    <aside class="right-panel"><header><b>PLAYERS</b><strong>1</strong></header><div class="server-title">IN THIS WORLD <small>ONLINE</small></div><article class="self-player"><span>✦</span><div><b id="nicknameValue">${esc(nickname)}</b><small>YOUR ADVENTURER · ONLINE</small></div></article><div class="right-stats"><div><small>PLAYER ID</small><b id="playerIdValue">—</b></div><div><small>RANK</small><b id="rankValue">Novice</b></div><div><small>CHAPTER</small><b id="chapterValue">1</b></div></div><button class="pixel-btn stats-btn" id="statsBtn">▤ PLAYER STATS⌄</button><div id="statsDetails" class="stats-details" hidden></div></aside>
    <footer class="bottom-bar"><div class="party-strip" id="partyStrip"><div class="empty-party">Loading team...</div></div><button class="summon-button" id="summonBtn"><span>✦</span><b>SUMMON</b><small>STARTER / HEROES</small></button></footer>
    <div class="toast" id="toast" aria-live="polite"></div>
  </main>`;
  document.querySelector('#fullscreenBtn').onclick=async()=>{try{if(!document.fullscreenElement){await document.documentElement.requestFullscreen?.();try{await screen.orientation?.lock?.('landscape');}catch{}}else await document.exitFullscreen?.();}catch{toast('Fullscreen tidak tersedia di browser ini.');}};
  document.querySelector('#logoutBtn').onclick=async()=>{cleanup();await supabase.auth.signOut();showHome();};
  document.querySelectorAll('.nav-btn').forEach(btn=>btn.onclick=()=>handleNav(btn.dataset.panel));
  document.querySelector('#pauseBtn').onclick=()=>{gameState.paused=!gameState.paused;document.querySelector('#pauseBtn').textContent=gameState.paused?'▶ RESUME':'Ⅱ PAUSE';document.querySelector('#battleStatus').textContent=gameState.paused?'BATTLE PAUSED':'YOUR TEAM IS FIGHTING';};
  document.querySelector('#speedBtn').onclick=()=>{gameState.speed=gameState.speed===1?2:gameState.speed===2?3:1;document.querySelector('#speedBtn').textContent=`» ${gameState.speed}×`;};
  document.querySelector('#autoBtn').onclick=()=>{gameState.auto=!gameState.auto;document.querySelector('#autoBtn').textContent=`AUTO: ${gameState.auto?'ON':'OFF'}`;};
  document.querySelector('#summonBtn').onclick=()=>showSummonPanel();
  document.querySelector('#statsBtn').onclick=()=>{const el=document.querySelector('#statsDetails');el.hidden=!el.hidden;};
  loadGameData(nickname);
}

function toast(message){const el=document.querySelector('#toast');if(!el)return;el.textContent=message;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2200);}
function handleNav(panel){document.querySelectorAll('.nav-btn').forEach(b=>b.classList.toggle('active',b.dataset.panel===panel));if(panel==='PLAY'){closePanel();return;}const p=gameState.progress||{};const content={HEROES:`<p class="modal-lead">Your collected heroes</p>${renderRoster(gameState.characters)}<div id="emberPreview" class="modal-preview"></div>`,BAG:`<p class="modal-lead">Adventurer inventory</p><div class="inventory-grid"><div>◆<b>${num(p.gold)}</b><small>GOLD</small></div><div>✧<b>${num(p.gems)}</b><small>GEMS</small></div><div>⚡<b>${num(p.stamina)} / ${num(p.max_stamina)}</b><small>STAMINA</small></div></div>`,PETS:'<p class="modal-lead">Pet system is waiting for your first companion.</p>',GUILD:'<p class="modal-lead">Guild portal — coming soon.</p>',MORE:`<div class="menu-list"><button id="profileMenu">PLAYER PROFILE</button><button id="helpMenu">HOW TO PLAY</button><button id="logoutMenu">LOG OUT</button></div>`,SHOP:'<p class="modal-lead">The shop will open in a future update.</p>'};openPanel(panel,content[panel]||'');if(panel==='HEROES'){const c=document.querySelector('#emberPreview');if(c){try{destroyEmberPreview=mountEmberPreview(c);}catch{c.textContent='Character preview unavailable';}}}if(panel==='MORE'){document.querySelector('#profileMenu').onclick=()=>openPanel('PLAYER PROFILE',`<div class="profile-details"><b>${esc(gameState.profile?.nickname||'Player')}</b><p>PLAYER ID: ${esc(gameState.profile?.player_id||'—')}</p><p>ACCOUNT CREATED: ${date(gameState.profile?.created_at)}</p></div>`);document.querySelector('#helpMenu').onclick=()=>openPanel('HOW TO PLAY','<p class="modal-lead">Your heroes automatically fight endless waves. Pause, change battle speed, or toggle AUTO. Use Heroes to view your team and Summon to claim starter heroes.</p>');document.querySelector('#logoutMenu').onclick=()=>document.querySelector('#logoutBtn').click();}}

async function showSummonPanel(){const claimed=!!gameState.profile?.starter_claimed_at;if(claimed){openPanel('SUMMON ALTAR',`<p class="modal-lead">Starter summon already claimed on ${date(gameState.profile.starter_claimed_at)}.</p><p class="modal-lead">Your current roster: ${gameState.characters.length} heroes.</p>${renderRoster(gameState.characters)}`);return;}openPanel('STARTER SUMMON','<p class="modal-lead">Claim your first five heroes and enter the infinite wave battle.</p><button class="pixel-btn gold summon-confirm" id="claimStarter">✦ SUMMON 5 STARTER HEROES</button><p class="form-message" id="summonMessage"></p>');document.querySelector('#claimStarter').onclick=async()=>{const b=document.querySelector('#claimStarter'),m=document.querySelector('#summonMessage');b.disabled=true;m.textContent='Calling the summoning altar...';try{const {data,error}=await supabase.rpc('claim_starter_characters');if(error)throw error;if(!data?.success||!Array.isArray(data.characters)||data.characters.length!==5)throw new Error('Summon response tidak sesuai.');closePanel();await loadGameData(gameState.profile.nickname);toast('5 starter heroes joined your team!');}catch(e){m.textContent=e.message||'Summon failed.';b.disabled=false;}};}

async function loadGameData(nickname){
  try{
    const {data:userData,error:userError}=await supabase.auth.getUser();if(userError||!userData.user)throw new Error('Sesi pemain tidak valid.');const userId=userData.user.id;
    const [{data:profile,error:profileError},{data:progress,error:progressError},{data:owned,error:charactersError}]=await Promise.all([
      supabase.from('player_profiles').select('nickname,player_id,created_at,starter_claimed_at').eq('user_id',userId).single(),
      supabase.from('player_progress').select('level,exp,gold,gems,stamina,max_stamina,player_rank,chapter').eq('user_id',userId).single(),
      supabase.from('player_characters').select('instance_id,level,game_characters(character_id,name,rarity,element,role)').eq('user_id',userId)
    ]);
    if(profileError)throw profileError;if(progressError)throw progressError;if(charactersError)throw charactersError;if(!profile||!progress)throw new Error('Player data incomplete.');
    gameState.profile=profile;gameState.progress=progress;gameState.characters=(owned||[]).filter(x=>x.game_characters).map(x=>({...x.game_characters,level:x.level}));
    gameState.wave=1;gameState.best=1;gameState.paused=false;
    updateHUD();startBattleLoop();
    document.querySelector('#partyStrip').innerHTML=renderParty(gameState.characters); mountEmberIdleSprites(document.querySelector('#partyStrip'));
    document.querySelector('#nicknameValue').textContent=profile.nickname||nickname;
    document.querySelector('#playerIdValue').textContent=profile.player_id||'—';document.querySelector('#rankValue').textContent=progress.player_rank||'Novice';document.querySelector('#chapterValue').textContent=num(progress.chapter);
    document.querySelector('#statsDetails').innerHTML=`<p>LEVEL ${num(progress.level)}</p><p>EXPERIENCE ${num(progress.exp)} EXP</p><p>CREATED ${date(profile.created_at)}</p><p>STAMINA ${num(progress.stamina)} / ${num(progress.max_stamina)}</p>`;
    document.querySelector('#teamLine').innerHTML=gameState.characters.slice(0,4).map((c,i)=>`<div class="battle-unit hero-unit unit-${i} formation-slot-${i} ${isEmberLyn(c)?'triple-swordsman-unit':''}" data-slot="${i}">${avatarMarkup(c,i)}<span class="unit-name">${esc(characterName(c))}</span><div class="unit-health"><i></i></div><small>LV ${num(c.level)}</small></div>`).join('')||'<div class="empty-party">SUMMON HEROES TO BUILD YOUR TEAM</div>'; mountEmberIdleSprites(document.querySelector('#teamLine'));
    if(!profile.starter_claimed_at)toast('Welcome! Open SUMMON to claim your starter team.');
  }catch(error){console.error(error);const arena=document.querySelector('#arena');if(arena)arena.innerHTML=`<div class="load-error"><b>WORLD LINK ERROR</b><p>${esc(error.message)}</p><button class="pixel-btn gold" id="retryLoad">RETRY</button></div>`;document.querySelector('#retryLoad')?.addEventListener('click',()=>loadGameData(nickname));}
}
function updateHUD(){const p=gameState.progress||{};document.querySelector('#levelValue').textContent=num(p.level||1);document.querySelector('#xpText').textContent=`${num(p.exp)} EXP`;document.querySelector('#xpBar').style.width=`${Math.min(100,Number(p.exp||0)%100)}%`;document.querySelector('#goldValue').textContent=num(p.gold);document.querySelector('#gemValue').textContent=num(p.gems);document.querySelector('#waveValue').textContent=num(gameState.wave);document.querySelector('#waveBest').textContent=`BEST ${num(gameState.best)} · INFINITE FRONTIER`;}
function playSlashSound(isSpecial=false){
  try{
    const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return;
    const ctx=playSlashSound.ctx||(playSlashSound.ctx=new Ctx());if(ctx.state==='suspended')ctx.resume();
    const now=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain();
    osc.type=isSpecial?'sawtooth':'triangle';osc.frequency.setValueAtTime(isSpecial?920:680,now);osc.frequency.exponentialRampToValueAtTime(130,now+.16);
    gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(isSpecial?.13:.075,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+.19);
    osc.connect(gain);gain.connect(ctx.destination);osc.start(now);osc.stop(now+.2);
  }catch(e){/* Audio may be blocked until the player interacts. */}
}
function showSlashEffect(actor){
  const arena=document.querySelector('#arena');if(!arena||!actor)return;
  const special=actor.classList.contains('triple-swordsman-unit');
  const effect=document.createElement('div');effect.className=`slash-particle${special?' slash-purple':''}`;effect.setAttribute('aria-hidden','true');
  const a=actor.getBoundingClientRect(),b=arena.getBoundingClientRect();effect.style.left=`${a.left-b.left+a.width*.72}px`;effect.style.top=`${a.top-b.top+a.height*.28}px`;arena.append(effect);setTimeout(()=>effect.remove(),520);
  const enemies=[...document.querySelectorAll('#enemyLine .enemy-unit')];const target=enemies[attackIndex%Math.max(1,enemies.length)];if(target){target.classList.remove('damage-hit');void target.offsetWidth;target.classList.add('damage-hit');setTimeout(()=>target.classList.remove('damage-hit'),360);}
  playSlashSound(special);
}
async function awardWaveExp(){
  if(waveRewardBusy)return;waveRewardBusy=true;
  try{
    const {data:userData,error:userError}=await supabase.auth.getUser();if(userError)throw userError;const userId=userData?.user?.id;if(!userId)throw new Error('Akun tidak ditemukan.');
    const current=gameState.progress||{};let exp=Number(current.exp||0)+25,level=Number(current.level||1);while(exp>=100){exp-=100;level++;}
    const {error}=await supabase.from('player_progress').update({exp,level}).eq('user_id',userId);if(error)throw error;
    gameState.progress={...current,exp,level};updateHUD();
    const stats=document.querySelector('#statsDetails');if(stats)stats.innerHTML=`<p>LEVEL ${num(level)}</p><p>EXPERIENCE ${num(exp)} / 100 EXP</p><p>CREATED ${date(gameState.profile?.created_at)}</p><p>STAMINA ${num(current.stamina)} / ${num(current.max_stamina)}</p>`;
    const status=document.querySelector('#battleStatus');if(status)status.textContent=`WAVE CLEAR · +25 EXP SAVED`;
  }catch(error){console.error('EXP save failed:',error);const status=document.querySelector('#battleStatus');if(status)status.textContent='WAVE CLEAR · EXP SAVE FAILED';}
  finally{waveRewardBusy=false;}
}
function startBattleLoop(){
  if(waveTimer)clearInterval(waveTimer);if(attackTimer)clearInterval(attackTimer);let progress=0;attackIndex=0;
  attackTimer=setInterval(()=>{
    if(gameState.paused||!gameState.auto)return;
    const units=[...document.querySelectorAll('#teamLine .battle-unit')];if(!units.length)return;
    units.forEach(u=>u.classList.remove('attacking'));const actor=units[attackIndex%units.length];attackIndex++;
    actor.classList.remove('attacking');void actor.offsetWidth;actor.classList.add('attacking');
    const status=document.querySelector('#battleStatus');if(status)status.textContent=`${actor.querySelector('.unit-name')?.textContent||'HERO'} · ATTACK!`;
    setTimeout(()=>{showSlashEffect(actor);actor.classList.remove('attacking');},430);
    setTimeout(()=>actor.classList.remove('attacking'),1100);
  },1250);
  waveTimer=setInterval(()=>{
    if(gameState.paused||!gameState.auto)return;progress+=gameState.speed*2.4;
    if(progress>=100){progress=0;gameState.wave++;gameState.best=Math.max(gameState.best,gameState.wave);updateHUD();void awardWaveExp();
      const title=document.querySelector('#arenaTitle');if(title)title.textContent=gameState.wave%5===0?'⚠ ELITE BOSS WAVE':'INFINITE WAVE';
      const sub=document.querySelector('#arenaSubtitle');if(sub)sub.textContent=`Wave ${gameState.wave} · New enemies approach!`;
      const enemies=document.querySelector('#enemyLine');if(enemies){const symbols=['☠','♜','✹','♟','◈'];const enemyNames=['SHADOW WRAITH','ONYX KNIGHT','VOID BEAST'];enemies.innerHTML=Array.from({length:3},(_,i)=>`<div class="enemy-unit enemy-${i} enemy-enter"><span>${symbols[(gameState.wave+i)%symbols.length]}</span><b>${enemyNames[(gameState.wave+i)%enemyNames.length]}</b><small>${gameState.wave%5===0?'ELITE BOSS':'WAVE '+gameState.wave}</small></div>`).join('');}
      document.querySelector('#battleFlash')?.classList.add('flash');setTimeout(()=>document.querySelector('#battleFlash')?.classList.remove('flash'),400);
    }
    const bar=document.querySelector('#waveProgress');if(bar)bar.textContent=`${Math.floor(progress)} / 100`;
  },160);
}

async function startApp(){showHome();const {data,error}=await supabase.auth.getSession();if(!error&&data.session){const nickname=data.session.user.user_metadata?.nickname||'Traveler';await showGame(nickname);}}
startApp();
