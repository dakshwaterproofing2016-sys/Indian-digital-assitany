import assert from 'node:assert/strict';

function installBrowserPolyfills() {
  const store = new Map<string, string>();
  const storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
  };

  if (typeof (globalThis as any).CustomEvent === 'undefined') {
    (globalThis as any).CustomEvent = class CustomEvent {
      type: string;
      detail: unknown;
      constructor(type: string, init?: { detail?: unknown }) {
        this.type = type;
        this.detail = init?.detail;
      }
    };
  }

  const fakeWindow = {
    localStorage: storage,
    dispatchEvent: () => true,
  };

  (globalThis as any).window = fakeWindow;
  (globalThis as any).localStorage = storage;
  if (typeof (globalThis as any).navigator === 'undefined') {
    (globalThis as any).navigator = { onLine: true };
  }
}

async function run() {
  installBrowserPolyfills();

  const {
    resolveProIndiaVoiceIntent,
    isLikelyProNavigationOrCommand,
    splitChainedProCommands,
  } = await import('../src/utils/proVoiceCommandRouter');
  const {
    applyVoiceKhataEntry,
    applyVoiceReminder,
    applyVoiceNoteOrTask,
    parseRelativeOrClockTime,
    parseVoiceKhataFromText,
    parseVoiceReminderFromText,
    parseVoiceNoteOrTaskFromText,
  } = await import('../src/utils/voiceFeatureActions');
  const { readReminders, toggleCompleteReminder, snoozeReminder, getDueReminders } = await import(
    '../src/utils/remindersEngine'
  );
  const { simpleHashPin } = await import('../src/utils/superFeaturesStore');
  const { saveOfflineLearnedQa, solveOfflineQuery } = await import('../src/utils/offlineEngine');
  const { collectAllCloudStores } = await import('../src/utils/cloudAutoSync');
  const {
    readAppPermissions,
    setSingleAppPermission,
    disableAllAppPermissions,
    isPermissionAllowed,
    resolveUserProfileName,
  } = await import('../src/utils/permissionsStore');
  const {
    parseRequestedVideoDurationSec,
    formatVideoDurationLabel,
  } = await import('../src/utils/videoDurationParser');
  const {
    isPrivateOrReservedIp,
    assertSafeExternalUrl,
  } = await import('../server/webSafety');
  const {
    detectRunAppLinkIntent,
    detectMakeLinkIntent,
    extractFirstUrlFromText,
  } = await import('../src/utils/universalLinkClient');
  const {
    haversineDistanceKm,
    computeDaysUntilDate,
    isSafeHttpUrl,
  } = await import('../src/utils/dailySovereignHelpers');

  let passed = 0;
  const check = async (name: string, fn: () => void | Promise<void>) => {
    await fn();
    passed++;
    console.log(`✓ ${name}`);
  };

  check('Pro Voice Router opens Apps Hub on Hindi/Hinglish voice command', () => {
    const intent = resolveProIndiaVoiceIntent('apps section kholo');
    assert.ok(intent);
    assert.equal(intent.type, 'open_apps_hub');
  });

  check('Pro Voice Router opens specific feature like Dukaan Khatabook', () => {
    const intent = resolveProIndiaVoiceIntent('dukaan khatabook feature kholo');
    assert.ok(intent);
    assert.equal(intent.type, 'open_app_feature');
    if (intent.type === 'open_app_feature') {
      assert.equal(intent.appId, 'khatabook');
    }
  });

  check('Pro Voice Router strips search-bar filler and keeps clean query', () => {
    const intent = resolveProIndiaVoiceIntent(
      'search bar me likh do india ka prime minister kon hai aur search karo'
    );
    assert.ok(intent);
    assert.equal(intent.type, 'search_bar_query');
    if (intent.type === 'search_bar_query') {
      assert.match(intent.query.toLowerCase(), /prime minister/);
    }
  });

  check('Pro Voice Router supports 3x Compare with ChatGPT/Gemini', () => {
    const intent = resolveProIndiaVoiceIntent('search bar me solar panel price 3x compare karo');
    assert.ok(intent);
    assert.equal(intent.type, 'search_bar_query');
    if (intent.type === 'search_bar_query') {
      assert.equal(intent.compare3x, true);
    }
  });

  check('Deep Voice Parser extracts Dukaan Khatabook udhaar & jama entries', () => {
    const udhaar = parseVoiceKhataFromText('Ramesh ke naam 500 udhaar likho');
    assert.ok(udhaar);
    assert.equal(udhaar.customerName, 'Ramesh');
    assert.equal(udhaar.txType, 'udhaar');
    assert.equal(udhaar.amount, 500);

    const res1 = applyVoiceKhataEntry(udhaar);
    assert.equal(res1.newBalance, 500);

    const jama = parseVoiceKhataFromText('Ramesh ke 200 rupaye jama karo');
    assert.ok(jama);
    assert.equal(jama.txType, 'jama');
    const res2 = applyVoiceKhataEntry(jama);
    assert.equal(res2.newBalance, 300);

    const routed = resolveProIndiaVoiceIntent('Ramesh ke naam 500 udhaar likho');
    assert.ok(routed);
    assert.equal(routed.type, 'voice_khata_entry');
  });

  check('Deep Voice Parser parses relative & clock reminders and persists them', () => {
    const fixedNow = new Date(2026, 5, 1, 10, 0, 0).getTime();
    const in15m = parseRelativeOrClockTime('15 minute baad chai pina', fixedNow);
    assert.equal(in15m - fixedNow, 15 * 60_000);

    const parsed = parseVoiceReminderFromText('10 minute baad dawai ka reminder lagao');
    assert.ok(parsed);
    assert.equal(parsed.category, 'health');

    const { reminder } = applyVoiceReminder({
      ...parsed,
      dueAt: Date.now() - 1000,
    });
    assert.ok(reminder);
    const due = getDueReminders(Date.now());
    assert.ok(due.some((r) => r.id === reminder.id));

    snoozeReminder(reminder.id, 15);
    assert.equal(
      getDueReminders(Date.now()).some((r) => r.id === reminder.id),
      false
    );

    toggleCompleteReminder(reminder.id);
    const updated = readReminders().find((r) => r.id === reminder.id);
    assert.equal(updated?.completed, true);
  });

  check('Deep Voice Parser writes Keep Notes and Tasks directly', () => {
    const notePayload = parseVoiceNoteOrTaskFromText('note save karo kal subah bank jana hai');
    assert.ok(notePayload);
    assert.equal(notePayload.kind, 'note');
    const noteMsg = applyVoiceNoteOrTask(notePayload);
    assert.match(noteMsg, /Note saved/);

    const taskPayload = parseVoiceNoteOrTaskFromText('task add karo GST bill bhejna hai');
    assert.ok(taskPayload);
    assert.equal(taskPayload.kind, 'task');
    const taskMsg = applyVoiceNoteOrTask(taskPayload);
    assert.match(taskMsg, /Task saved/);
  });

  check('Likely navigation detector flags smart AI voice actions', () => {
    assert.equal(isLikelyProNavigationOrCommand('Suresh ke khata me 350 likh do'), true);
    assert.equal(isLikelyProNavigationOrCommand('india ka capital kya hai'), false);
  });

  check('PIN hash is deterministic and collision-resistant for distinct 4-digit PINs', () => {
    assert.equal(simpleHashPin('1234'), simpleHashPin('1234'));
    assert.notEqual(simpleHashPin('1234'), simpleHashPin('4321'));
  });

  check('Offline Engine accurately evaluates math expressions without eval', () => {
    const res = solveOfflineQuery('calculate 25 * 4 + 10', []);
    assert.equal(res.handled, true);
    assert.equal(res.category, 'math');
    assert.match(res.answer, /110/);
  });

  check('Cloud Auto Sync compacts base64 payloads and stays lightweight', () => {
    const fakeThreads = [
      {
        id: 't1',
        title: 'Test Thread',
        mode: 'chat',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: [
          {
            id: 'm1',
            role: 'user',
            content: 'Hello',
            timestamp: Date.now(),
            attachments: [
              { id: 'a1', name: 'img.png', mimeType: 'image/png', size: 30000, data: 'A'.repeat(25000) },
            ],
          },
        ],
      },
    ];
    window.localStorage.setItem('aether_threads_v1', JSON.stringify(fakeThreads));
    const stores = collectAllCloudStores();
    assert.ok(stores.aether_threads_v1);
    assert.ok(stores.aether_threads_v1.length < 1000);
    assert.ok(stores.__syncUpdatedAt);
  });

  check('Pro Voice Router opens Promote & Ad Kit when user asks to promote/famous the app', () => {
    const intent = resolveProIndiaVoiceIntent('mere app ka ad bana ke famous karo');
    assert.ok(intent);
    assert.equal(intent.type, 'open_promote_kit');
  });

  check('Offline Engine solves GST, EMI, and Age calculators locally', () => {
    const gst = solveOfflineQuery('gst 18% on 2500', []);
    assert.equal(gst.handled, true);
    assert.match(gst.answer, /450\.00/);
    assert.match(gst.answer, /2,950/);

    const emi = solveOfflineQuery('emi 500000 9% 60', []);
    assert.equal(emi.handled, true);
    assert.match(emi.answer, /10,379/);

    const age = solveOfflineQuery('age 08-04-2016', []);
    assert.equal(age.handled, true);
    assert.match(age.answer, /years/);
  });

  check('Offline Learned Brain caches online Q&A and answers offline queries from cache', () => {
    saveOfflineLearnedQa(
      'Bharat ka sabse lamba highway kaun sa hai',
      'NH 44 (Srinagar se Kanyakumari tak) Bharat ka sabse lamba highway hai.'
    );
    const cached = solveOfflineQuery('Bharat ka sabse lamba highway', []);
    assert.equal(cached.handled, true);
    assert.equal(cached.category, 'cache');
    assert.match(cached.answer, /NH 44/);
  });

  check('Pro Voice Router handles two-subject 3x Compare and follow-up target comparison', () => {
    const dual = resolveProIndiaVoiceIntent(
      'search bar me solar panel search karo aur isse inverter se 3x compare karo'
    );
    assert.ok(dual);
    assert.equal(dual.type, 'search_bar_query');
    if (dual.type === 'search_bar_query') {
      assert.equal(dual.compare3x, true);
      assert.match(dual.query.toLowerCase(), /solar panel vs inverter/);
    }

    const followUp = resolveProIndiaVoiceIntent('isse ChatGPT se 3x compare karo');
    assert.ok(followUp);
    assert.equal(followUp.type, 'compare_last_with_target');
    if (followUp.type === 'compare_last_with_target') {
      assert.equal(followUp.target, 'ChatGPT');
    }
  });

  check('Pro Voice Router handles navigation, scroll, language, privacy, copy, share, and Hindi synonyms', () => {
    assert.equal(resolveProIndiaVoiceIntent('peeche jao')?.type, 'go_back');
    assert.equal(resolveProIndiaVoiceIntent('niche scroll karo')?.type, 'scroll_page');
    assert.equal(resolveProIndiaVoiceIntent('answer copy karo')?.type, 'copy_last_answer');
    assert.equal(resolveProIndiaVoiceIntent('chat share karo')?.type, 'share_chat');
    assert.equal(resolveProIndiaVoiceIntent('privacy lock on karo')?.type, 'toggle_privacy_lock');

    const langIntent = resolveProIndiaVoiceIntent('bhojpuri me bolo');
    assert.ok(langIntent);
    assert.equal(langIntent.type, 'set_language');
    if (langIntent.type === 'set_language') {
      assert.equal(langIntent.language, 'bhojpuri');
    }

    const panchang = resolveProIndiaVoiceIntent('aaj ka panchang kholo');
    assert.ok(panchang);
    assert.equal(panchang.type, 'open_app_feature');
    if (panchang.type === 'open_app_feature') {
      assert.equal(panchang.appId, 'panchang_cards');
    }
  });

  check('Pro Voice Router handles studio timer/GST commands and auto-interrupt toggle', () => {
    const tStart = resolveProIndiaVoiceIntent('timer start karo');
    assert.ok(tStart);
    assert.equal(tStart.type, 'studio_voice_command');
    if (tStart.type === 'studio_voice_command') {
      assert.equal(tStart.command, 'timer_start');
    }

    const tPause = resolveProIndiaVoiceIntent('timer pause karo');
    assert.ok(tPause);
    assert.equal(tPause.type, 'studio_voice_command');
    if (tPause.type === 'studio_voice_command') {
      assert.equal(tPause.command, 'timer_pause');
    }

    const gst = resolveProIndiaVoiceIntent('gst 5000 daalo');
    assert.ok(gst);
    assert.equal(gst.type, 'studio_voice_command');
    if (gst.type === 'studio_voice_command') {
      assert.equal(gst.command, 'gst_set');
      assert.equal(gst.amount, 5000);
    }

    const aiToggle = resolveProIndiaVoiceIntent('auto interrupt on karo');
    assert.ok(aiToggle);
    assert.equal(aiToggle.type, 'toggle_auto_interrupt');
    if (aiToggle.type === 'toggle_auto_interrupt') {
      assert.equal(aiToggle.enabled, true);
    }
  });

  check('Permissions Store toggles individual/all permissions and resolves real profile name', () => {
    setSingleAppPermission('camera', false);
    assert.equal(isPermissionAllowed('camera'), false);
    assert.equal(isPermissionAllowed('microphone'), true);
    assert.equal(readAppPermissions().promptedOnce, true);

    disableAllAppPermissions();
    assert.equal(isPermissionAllowed('microphone'), false);
    assert.equal(isPermissionAllowed('camera'), false);
    assert.equal(isPermissionAllowed('gallery'), false);
    assert.equal(isPermissionAllowed('location'), false);
    assert.equal(isPermissionAllowed('notifications'), false);

    setSingleAppPermission('gallery', true);
    assert.equal(isPermissionAllowed('gallery'), true);

    assert.equal(
      resolveUserProfileName('Aarav Sharma', { displayName: 'Google Name', email: 'test@example.com' }),
      'Aarav Sharma'
    );
    assert.equal(
      resolveUserProfileName('', { displayName: 'Priya Verma', email: 'priya@example.com' }),
      'Priya Verma'
    );
    assert.equal(
      resolveUserProfileName('', { displayName: null, email: 'rohit.kumar@example.com' }),
      'Rohit Kumar'
    );
    assert.equal(resolveUserProfileName('', null), 'Guest User');
  });

  check('Composer draft vault persists text/mode across reload and clears cleanly', async () => {
    const {
      savePendingComposerDraft,
      readPendingComposerDraft,
      clearPendingComposerDraft,
      base64ToBlobUrl,
    } = await import('../src/utils/indexedMediaVault');

    savePendingComposerDraft({
      input: 'Is photo ka bill check karo',
      heroCommandInput: '',
      heroMode: 'photo',
      activeThreadId: 'thread-abc',
    });
    const restored = readPendingComposerDraft();
    assert.ok(restored);
    assert.equal(restored.input, 'Is photo ka bill check karo');
    assert.equal(restored.heroMode, 'photo');
    assert.equal(restored.activeThreadId, 'thread-abc');

    clearPendingComposerDraft();
    assert.equal(readPendingComposerDraft(), null);

    const preview = base64ToBlobUrl('image/png', 'AAAA');
    assert.equal(preview, 'data:image/png;base64,AAAA');
    assert.equal(base64ToBlobUrl('video/mp4', '__idb_blob__'), undefined);
  });

  check('Chained voice command splitter splits multi-step commands while preserving 3x compare queries', () => {
    const chained = splitChainedProCommands('dark mode on karo aur home screen kholo');
    assert.equal(chained.length, 2);
    assert.equal(resolveProIndiaVoiceIntent(chained[0])?.type, 'toggle_theme');
    assert.equal(resolveProIndiaVoiceIntent(chained[1])?.type, 'open_home');

    const preservedCompare = splitChainedProCommands(
      'solar panel search karo aur isse inverter se 3x compare karo'
    );
    assert.equal(preservedCompare.length, 1);
  });

  check('Pro Voice Router handles Camera, Gallery, Permissions, and Profile Rename commands', () => {
    const cam = resolveProIndiaVoiceIntent('camera kholo');
    assert.equal(cam?.type, 'open_camera');

    const gal = resolveProIndiaVoiceIntent('phone ki gallery kholo');
    assert.equal(gal?.type, 'open_gallery');

    const permOff = resolveProIndiaVoiceIntent('camera permission band karo');
    assert.ok(permOff);
    assert.equal(permOff.type, 'set_permission');
    if (permOff.type === 'set_permission') {
      assert.equal(permOff.permission, 'camera');
      assert.equal(permOff.enabled, false);
    }

    const rename = resolveProIndiaVoiceIntent('mera naam badal kar Rahul Kumar rakho');
    assert.ok(rename);
    assert.equal(rename.type, 'set_profile_name');
    if (rename.type === 'set_profile_name') {
      assert.equal(rename.name, 'Rahul Kumar');
    }
  });

  check('Pro Voice Router routes Translate, Maps Route, Writer, Trip Split, and Billing commands', () => {
    const tr = resolveProIndiaVoiceIntent('translate Hello good morning');
    assert.equal(tr?.type, 'studio_voice_command');
    if (tr?.type === 'studio_voice_command') {
      assert.equal(tr.command, 'translate_text');
      assert.equal(tr.text, 'Hello good morning');
    }

    const rt = resolveProIndiaVoiceIntent('Patna Junction ka route dikhao');
    assert.equal(rt?.type, 'studio_voice_command');
    if (rt?.type === 'studio_voice_command') {
      assert.equal(rt.command, 'maps_route');
      assert.equal(rt.text, 'Patna Junction');
    }

    const wr = resolveProIndiaVoiceIntent('2 days sick leave ka email likho');
    assert.equal(wr?.type, 'studio_voice_command');
    if (wr?.type === 'studio_voice_command') {
      assert.equal(wr.command, 'writer_draft');
    }

    const exp = resolveProIndiaVoiceIntent('trip me dinner ke 850 kharch likho');
    assert.equal(exp?.type, 'studio_voice_command');
    if (exp?.type === 'studio_voice_command') {
      assert.equal(exp.command, 'trip_add_expense');
      assert.equal(exp.amount, 850);
    }

    const billTab = resolveProIndiaVoiceIntent('billing tab kholo');
    assert.equal(billTab?.type, 'studio_voice_command');
    if (billTab?.type === 'studio_voice_command') {
      assert.equal(billTab.command, 'khata_tab');
      assert.equal(billTab.tab, 'billing');
    }
  });

  check('Video Duration Parser parses exact seconds, minutes, hours, and Hinglish idioms accurately', () => {
    assert.equal(parseRequestedVideoDurationSec('15 second ka space video banao'), 15);
    assert.equal(parseRequestedVideoDurationSec('30 sec mountain sunset clip'), 30);
    assert.equal(parseRequestedVideoDurationSec('2 minute ka nature documentary banao'), 120);
    assert.equal(parseRequestedVideoDurationSec('1 ghanta ka rain relax video banao'), 3600);
    assert.equal(parseRequestedVideoDurationSec('1 hour 30 min fireplace video'), 5400);
    assert.equal(parseRequestedVideoDurationSec('aadha ghanta forest waterfall video'), 1800);
    assert.equal(parseRequestedVideoDurationSec('aadha minute reel'), 30);
    assert.equal(parseRequestedVideoDurationSec('2:30 ocean waves video'), 150);
    assert.equal(parseRequestedVideoDurationSec('5 ghante ultra long video'), 10800);
    assert.equal(parseRequestedVideoDurationSec('tiger in forest', 25), 25);

    assert.equal(formatVideoDurationLabel(45), '45s');
    assert.equal(formatVideoDurationLabel(120), '2m');
    assert.equal(formatVideoDurationLabel(150), '2m 30s');
    assert.equal(formatVideoDurationLabel(3600), '1h');
    assert.equal(formatVideoDurationLabel(5400), '1h 30m');
  });

  await check('SSRF Safety blocks loopback, private CIDRs, cloud metadata, and non-HTTP schemes', async () => {
    assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
    assert.equal(isPrivateOrReservedIp('10.24.1.5'), true);
    assert.equal(isPrivateOrReservedIp('172.16.0.1'), true);
    assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
    assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
    assert.equal(isPrivateOrReservedIp('::1'), true);
    assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);

    await assert.rejects(() => assertSafeExternalUrl('http://127.0.0.1:3000/secret'));
    await assert.rejects(() => assertSafeExternalUrl('http://169.254.169.254/latest/meta-data/'));
    await assert.rejects(() => assertSafeExternalUrl('http://localhost/admin'));
    await assert.rejects(() => assertSafeExternalUrl('javascript:alert(1)'));
  });

  check('Universal Link & App Runner intents parse app URLs, link creation prompts, and voice commands', () => {
    assert.equal(
      extractFirstUrlFromText('ye app chalao https://excalidraw.com please'),
      'https://excalidraw.com'
    );
    assert.equal(
      detectRunAppLinkIntent('ye app chalao https://excalidraw.com'),
      'https://excalidraw.com'
    );
    assert.equal(
      detectRunAppLinkIntent('https://photopea.com'),
      'https://photopea.com'
    );
    assert.equal(detectMakeLinkIntent('iska link bana do'), '');
    assert.equal(
      detectMakeLinkIntent('make link for Mera Dukaan Offer 50% OFF'),
      'Mera Dukaan Offer 50% OFF'
    );

    const linkMakerVoice = resolveProIndiaVoiceIntent('link maker kholo');
    assert.equal(linkMakerVoice?.type, 'open_app_feature');
    if (linkMakerVoice?.type === 'open_app_feature') {
      assert.equal(linkMakerVoice.appId, 'link_maker');
    }

    const watchVoice = resolveProIndiaVoiceIntent('watch and learn video hub kholo');
    assert.equal(watchVoice?.type, 'open_app_feature');
    if (watchVoice?.type === 'open_app_feature') {
      assert.equal(watchVoice.appId, 'watch_learn');
    }

    const vaultVoice = resolveProIndiaVoiceIntent('smart photo vault kholo');
    assert.equal(vaultVoice?.type, 'open_app_feature');
    if (vaultVoice?.type === 'open_app_feature') {
      assert.equal(vaultVoice.appId, 'photo_vault');
    }

    const runUrlVoice = resolveProIndiaVoiceIntent('ye app chalao https://excalidraw.com');
    assert.equal(runUrlVoice?.type, 'open_app_url');
    if (runUrlVoice?.type === 'open_app_url') {
      assert.equal(runUrlVoice.url, 'https://excalidraw.com');
    }
  });

  check('Daily Habit Studios voice intents + GPS Haversine + Expiry Countdown + URL guard work accurately', () => {
    const meraDin = resolveProIndiaVoiceIntent('mera din morning brief kholo');
    assert.equal(meraDin?.type, 'open_app_feature');
    if (meraDin?.type === 'open_app_feature') assert.equal(meraDin.appId, 'mera_din');

    const rail = resolveProIndiaVoiceIntent('train status aur station alarm kholo');
    assert.equal(rail?.type, 'open_app_feature');
    if (rail?.type === 'open_app_feature') assert.equal(rail.appId, 'rail_yatra');

    const expiry = resolveProIndiaVoiceIntent('expiry vault kholo');
    assert.equal(expiry?.type, 'open_app_feature');
    if (expiry?.type === 'open_app_feature') assert.equal(expiry.appId, 'expiry_vault');

    // New Delhi (28.642, 77.220) to Patna Jn (25.603, 85.137) is ~850 km
    const dist = haversineDistanceKm(28.642, 77.22, 25.603, 85.137);
    assert.ok(dist > 800 && dist < 900);
    assert.equal(haversineDistanceKm(25.603, 85.137, 25.603, 85.137), 0);

    const fixedNow = new Date(2026, 4, 1, 10, 0, 0).getTime(); // May 1, 2026
    assert.equal(computeDaysUntilDate('2026-05-08', fixedNow), 7);
    assert.equal(computeDaysUntilDate('2026-04-30', fixedNow), -1);

    assert.equal(isSafeHttpUrl('https://indianrailways.gov.in'), true);
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpUrl('data:text/html,<h1>x</h1>'), false);
  });

  await check('Editorial Writing Craft detects writing intent, enforces anti-cliche guardrails, and builds polish prompts', async () => {
    const {
      isCreativeOrEditorialPrompt,
      buildWritingCraftInstruction,
      buildSmartWriterSystemInstruction,
      buildSmartWriterPrompt,
    } = await import('../server/writingCraft');

    assert.equal(isCreativeOrEditorialPrompt('Write a heartfelt speech on Indian youth'), true);
    assert.equal(isCreativeOrEditorialPrompt('Ek accha leave letter likho'), true);
    assert.equal(isCreativeOrEditorialPrompt('2+2 kitna hota hai'), false);

    const stdCraft = buildWritingCraftInstruction({ isWritingTask: true });
    assert.match(stdCraft, /Anti-Clich/i);
    assert.match(stdCraft, /delve into/i);
    assert.match(stdCraft, /EDITORIAL & AUTHORIAL CRAFT/);

    const spokenCraft = buildWritingCraftInstruction({ spoken: true });
    assert.match(spokenCraft, /SPOKEN CRAFT/);
    assert.doesNotMatch(spokenCraft, /Markdown headings/);

    const sysInst = buildSmartWriterSystemInstruction('Hinglish');
    assert.match(sysInst, /Hinglish/);
    assert.match(sysInst, /Senior Editorial Writer/);

    const polishPrompt = buildSmartWriterPrompt({
      action: 'polish',
      category: 'Office Leave Email',
      recipient: 'Manager',
      details: 'Fever leave',
      tone: 'Polite Formal',
      language: 'English',
      length: 'short',
      existingSubject: 'Leave',
      existingDraft: 'I am writing to inform you I am sick.',
    });
    assert.match(polishPrompt, /Refine and upgrade the existing Office Leave Email/);
    assert.match(polishPrompt, /alternateOpening/);
  });

  await check('Creative Studio sanitizes SVGs, classifies modules, enforces quotas, and routes voice commands', async () => {
    const {
      sanitizeSvgMarkup,
      isVectorDesignModule,
      isPixelTransformModule,
      isDiffusionModelDependentModule,
      checkAndConsumeCreativeQuota,
    } = await import('../server/creativeStudio');

    const dirtySvg =
      '<svg onclick="alert(1)"><script>evil()</script><rect width="100" height="100" fill="#38BDF8"/><a href="javascript:alert(2)">x</a></svg>';
    const cleanSvg = sanitizeSvgMarkup(dirtySvg, 1024, 1024);
    assert.doesNotMatch(cleanSvg, /<script|onclick|javascript:/i);
    assert.match(cleanSvg, /viewBox="0 0 1024 1024"/);

    assert.equal(isVectorDesignModule('logo_designer'), true);
    assert.equal(isPixelTransformModule('background_removal'), true);
    assert.equal(isDiffusionModelDependentModule('text_to_image'), true);

    const q = checkAndConsumeCreativeQuota('unit-test-creative');
    assert.equal(q.allowed, true);
    assert.equal(q.limit, 40);

    const csVoice = resolveProIndiaVoiceIntent('creative studio kholo');
    assert.equal(csVoice?.type, 'open_app_feature');
    if (csVoice?.type === 'open_app_feature') assert.equal(csVoice.appId, 'creative_studio');
  });

  await check('Writing Studio checks clarification, RTL, quotas, workflow prompts, and voice routing', async () => {
    const {
      detectMissingEssentialInfo,
      isRtlLanguage,
      checkAndConsumeWritingQuota,
      buildWritingStudioPrompt,
      buildWritingStudioSystemInstruction,
    } = await import('../server/writingStudio');

    assert.equal(isRtlLanguage('Arabic (RTL)'), true);
    assert.equal(isRtlLanguage('Urdu (RTL)'), true);
    assert.equal(isRtlLanguage('Hinglish'), false);

    const missing = detectMissingEssentialInfo({
      tool: 'resume',
      style: 'Professional',
      length: 'medium',
      language: 'English',
      action: 'generate',
      topic: 'Resume',
    });
    assert.ok(missing.length > 0);

    const sys = buildWritingStudioSystemInstruction({
      tool: 'essay',
      style: 'Academic',
      length: 'long',
      language: 'Hinglish -> Natural Hindi',
      action: 'generate',
      topic: 'AI in rural schools',
    });
    assert.match(sys, /NEVER invent facts/);
    assert.match(sys, /Academic/);

    const contPrompt = buildWritingStudioPrompt({
      tool: 'story',
      style: 'Storytelling',
      length: 'medium',
      language: 'English',
      action: 'continue_writing',
      topic: '',
      existingText: 'The train slowed down near Gaya junction as mist rolled across the platform.',
      versionsCount: 2,
    });
    assert.match(contPrompt, /Continue writing seamlessly/);
    assert.match(contPrompt, /Generate 2 seamless/);

    const wq = checkAndConsumeWritingQuota('unit-test-writing');
    assert.equal(wq.allowed, true);
    assert.equal(wq.limit, 60);

    const wsVoice = resolveProIndiaVoiceIntent('writing studio kholo');
    assert.equal(wsVoice?.type, 'open_app_feature');
    if (wsVoice?.type === 'open_app_feature') assert.equal(wsVoice.appId, 'writing_studio');
  });

  await check('Voice Biometrics DSP verifies owner voice, rejects distinct speaker, and blocks spoofing/noise', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const {
      extractVoiceBiometrics,
      buildOwnerVoiceTemplate,
      verifySpeakerAgainstOwner,
      generateTestAudioSignal,
      extractWakeWordCommand,
      isSensitiveCommandText,
      ENROLLMENT_PROMPTS,
      verifyPassageCompleteness,
    } = await import('../src/utils/voiceBiometricsEngine');

    // Verify all 3 mandatory unique reading passages
    assert.equal(ENROLLMENT_PROMPTS.length, 3);
    assert.match(ENROLLMENT_PROMPTS[0].text, /Hello INDIA\. My name is the registered user/);
    assert.match(ENROLLMENT_PROMPTS[1].text, /Technology is changing the world/);
    assert.match(ENROLLMENT_PROMPTS[2].text, /Today I am registering my voice with INDIA/);

    const fullPass1 = verifyPassageCompleteness(
      ENROLLMENT_PROMPTS[0].text,
      ENROLLMENT_PROMPTS[0].text,
      7.2,
      true
    );
    assert.equal(fullPass1.complete, true);

    const earlyStop1 = verifyPassageCompleteness(
      ENROLLMENT_PROMPTS[0].text,
      'Hello INDIA my name is the registered user',
      3.2,
      true
    );
    assert.equal(earlyStop1.complete, false);

    const briefOffline = verifyPassageCompleteness(
      ENROLLMENT_PROMPTS[1].text,
      '',
      1.8,
      false
    );
    assert.equal(briefOffline.complete, false);

    const synthesizeOwnerVoice = (f0Base: number, durationSec = 1.6, sampleRate = 44100) => {
      const len = Math.floor(durationSec * sampleRate);
      const out = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const jitter =
          3.4 * Math.sin(2 * Math.PI * 4.7 * t) + 1.5 * Math.cos(2 * Math.PI * 10.3 * t);
        const f0 = f0Base + jitter;
        const gate = Math.sin(2 * Math.PI * 1.9 * t) > -0.45 ? 1 : 0.14;
        const breath = (((Math.sin(i * 45.123) * 14981.3) % 1) * 2 - 1) * 0.025;
        out[i] =
          gate *
            (0.45 * Math.sin(2 * Math.PI * f0 * t) +
              0.36 * Math.sin(2 * Math.PI * 2 * f0 * t) +
              0.24 * Math.sin(2 * Math.PI * 520 * t) +
              0.17 * Math.sin(2 * Math.PI * 1420 * t) +
              0.11 * Math.sin(2 * Math.PI * 2900 * t) +
              0.08 * Math.sin(2 * Math.PI * 8200 * t)) +
          breath;
      }
      return out;
    };

    const s1 = extractVoiceBiometrics(synthesizeOwnerVoice(132), 44100);
    const s2 = extractVoiceBiometrics(synthesizeOwnerVoice(134), 44100);
    const s3 = extractVoiceBiometrics(synthesizeOwnerVoice(130), 44100);
    assert.equal(s1.qualityOk, true);
    assert.equal(s1.antiSpoof.spoofSuspected, false);

    const template = await buildOwnerVoiceTemplate({
      ownerLabel: 'Test Owner',
      samples: [s1, s2, s3],
      strictness: 'balanced',
      enrollmentLanguages: ['English', 'Hindi'],
      recoveryPasscode: '9482',
    });
    assert.equal(template.sampleCount, 3);
    assert.ok(template.recoveryPassHash.length >= 32);

    const ownerProbe = extractVoiceBiometrics(synthesizeOwnerVoice(133), 44100);
    const ownerRes = verifySpeakerAgainstOwner(ownerProbe, template);
    assert.equal(ownerRes.state, 'OWNER_VERIFIED');

    const impostorProbe = extractVoiceBiometrics(generateTestAudioSignal('distinct_speaker'), 44100);
    const impostorRes = verifySpeakerAgainstOwner(impostorProbe, template);
    assert.equal(impostorRes.state, 'UNKNOWN_SPEAKER');

    const ttsProbe = extractVoiceBiometrics(generateTestAudioSignal('synthetic_tts'), 44100);
    const ttsRes = verifySpeakerAgainstOwner(ttsProbe, template);
    assert.equal(ttsRes.state, 'VERIFICATION_FAILED');
    assert.equal(ttsRes.antiSpoof.spoofSuspected, true);

    const replayProbe = extractVoiceBiometrics(generateTestAudioSignal('simulated_replay'), 44100);
    const replayRes = verifySpeakerAgainstOwner(replayProbe, template);
    assert.equal(replayRes.state, 'VERIFICATION_FAILED');
    assert.equal(replayRes.antiSpoof.spoofSuspected, true);

    const noiseProbe = extractVoiceBiometrics(generateTestAudioSignal('background_noise'), 44100);
    const noiseRes = verifySpeakerAgainstOwner(noiseProbe, template);
    assert.equal(noiseRes.state, 'VERIFICATION_FAILED');

    const wake1 = extractWakeWordCommand('Hey INDIA aaj ka mausam batao');
    assert.equal(wake1.wakeDetected, true);
    assert.equal(wake1.commandText, 'aaj ka mausam batao');

    const wakeOnly = extractWakeWordCommand('Hey INDIA');
    assert.equal(wakeOnly.wakeDetected, true);
    assert.equal(wakeOnly.commandText, '');

    assert.equal(isSensitiveCommandText('delete my voice profile').sensitive, true);
    assert.equal(isSensitiveCommandText('open https://example.com').sensitive, true);
    assert.equal(isSensitiveCommandText('call mom now').sensitive, true);
    assert.equal(isSensitiveCommandText('send message to Rahul').sensitive, true);
    assert.equal(isSensitiveCommandText('what is the capital of India').sensitive, false);

    const regIntent = resolveProIndiaVoiceIntent('open india assistant');
    assert.equal(regIntent?.type, 'open_app_feature');
    if (regIntent?.type === 'open_app_feature') assert.equal(regIntent.appId, 'voice_security');

    assert.equal(
      fs.existsSync(path.resolve('native/android/app/src/main/java/ai/india/assistant/voice/IndiaVoiceInteractionService.kt')),
      true
    );
    assert.equal(
      fs.existsSync(path.resolve('native/android/app/src/main/res/xml/voice_interaction_service.xml')),
      true
    );
    assert.equal(
      fs.existsSync(path.resolve('native/ios/App/IndiaVoiceAssistantManager.swift')),
      true
    );
  });

  await check('Hey India Assistant enforces wake phrases, silence noise filter, and zero-markdown/emoji/URL TTS output', async () => {
    const { extractWakeWordCommand } = await import('../src/utils/voiceBiometricsEngine');
    const {
      sanitizeForVoiceTTS,
      limitSpokenSentences,
      getHeyIndiaWakeGreeting,
      isTrivialVoiceNoise,
    } = await import('../src/utils/voiceTtsSanitizer');

    // Devanagari & ambient lead-in wake phrases
    const devWake = extractWakeWordCommand('हे इंडिया आज का मौसम कैसा है');
    assert.equal(devWake.wakeDetected, true);
    assert.equal(devWake.commandText, 'आज का मौसम कैसा है');

    const ambientWake = extractWakeWordCommand('arey hey india what is 500 rupees in dollars');
    assert.equal(ambientWake.wakeDetected, true);
    assert.equal(ambientWake.commandText, 'what is 500 rupees in dollars');

    const background = extractWakeWordCommand('pass me the water bottle');
    assert.equal(background.wakeDetected, false);

    // Greetings & noise filter
    assert.match(getHeyIndiaWakeGreeting('Hey India', 'en'), /Yes, how can I help you\?/);
    assert.match(
      getHeyIndiaWakeGreeting('Suno hey india', 'hinglish'),
      /Ji, bataiye main aapki kya madad kar sakta hoon\?/
    );
    assert.equal(isTrivialVoiceNoise('um...'), true);
    assert.equal(isTrivialVoiceNoise('aaj ka weather'), false);

    // Zero markdown, bullets, emojis, URLs + 3-sentence limit
    const dirty =
      '# Weather Update ☀️\n- Today in **Delhi** it is 28°C! 🎉\n- Check https://weather.example.com for [details](https://example.com).\n3. Carry water.\n4. Extra fourth sentence should trim.';
    const cleanTts = sanitizeForVoiceTTS(dirty);
    assert.equal(/[*#`]|https?:\/\//.test(cleanTts), false);
    assert.equal(cleanTts.includes('☀️') || cleanTts.includes('🎉'), false);
    assert.equal(cleanTts.includes('details'), true);

    const shortReply = limitSpokenSentences(
      'Sentence one is here. Sentence two is Rs. 500 only. Sentence three ends nicely. Sentence four must not speak.',
      3
    );
    assert.equal(shortReply.includes('Sentence three ends nicely.'), true);
    assert.equal(shortReply.includes('Sentence four'), false);
  });

  await check('Veo Flow Video Director normalizes Hinglish/English ideas into continuous 3-5 scene Veo blueprints', async () => {
    const { normalizeVeoBlueprint } = await import('../server/videoDirector.ts');

    const fallbackBp = normalizeVeoBlueprint(null, 'Ek ladka baarish me kagaz ki naav chala raha hai');
    assert.ok(fallbackBp.scenes.length >= 3 && fallbackBp.scenes.length <= 5);
    assert.equal(fallbackBp.scenes[0].continuity_mode, 'text_to_video');
    assert.match(fallbackBp.scenes[0].reference_frame_instruction, /Generate fresh starting frame/i);
    for (let i = 1; i < fallbackBp.scenes.length; i++) {
      assert.equal(fallbackBp.scenes[i].continuity_mode, 'image_and_text_to_video');
      assert.match(fallbackBp.scenes[i].reference_frame_instruction, new RegExp(`Scene ${i}`));
    }
    const sumDur = fallbackBp.scenes.reduce((acc, s) => acc + s.duration_seconds, 0);
    assert.equal(fallbackBp.total_estimated_duration_seconds, sumDur);
    assert.ok(fallbackBp.post_processing_instructions.stitching.length > 0);
    assert.ok(fallbackBp.post_processing_instructions.audio_mix.length > 0);

    const customBp = normalizeVeoBlueprint(
      {
        project_title: 'Monsoon Paper Boat',
        overall_visual_style: 'Photorealistic 4K, warm tungsten reflections, 35mm lens',
        character_consistency_anchor: '8-year-old Indian boy in yellow raincoat',
        scenes: [
          {
            scene_number: 1,
            duration_seconds: 12,
            camera_setup: { shot_type: 'Wide shot', camera_movement: 'Dolly-in', angle: 'Low angle' },
            veo_generation_prompt: '8-year-old Indian boy in yellow raincoat crouches beside rain puddle.',
            audio_and_sfx_prompt: 'Steady monsoon rain patter on tarmac.',
          },
          {
            scene_number: 2,
            duration_seconds: 3,
            veo_generation_prompt: '8-year-old Indian boy in yellow raincoat launches folded newspaper boat.',
            audio_and_sfx_prompt: 'Gentle splash and boy laughing softly.',
          },
          {
            scene_number: 3,
            duration_seconds: 7,
            veo_generation_prompt: 'Paper boat sails smoothly past glowing streetlamp reflections.',
          },
          {
            scene_number: 4,
            duration_seconds: 6,
            veo_generation_prompt: '8-year-old Indian boy in yellow raincoat smiles as sunset breaks through clouds.',
          },
        ],
      },
      'Monsoon boy paper boat'
    );
    assert.equal(customBp.scenes.length, 4);
    assert.equal(customBp.scenes[0].duration_seconds, 8);
    assert.equal(customBp.scenes[1].duration_seconds, 5);
    assert.equal(customBp.scenes[0].continuity_mode, 'text_to_video');
    assert.equal(customBp.scenes[3].continuity_mode, 'image_and_text_to_video');
    assert.equal(customBp.total_estimated_duration_seconds, 8 + 5 + 7 + 6);
  });

  await check('PWABuilder APK manifest, icons, screenshots, offline page, and assetlinks are valid', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');

    const manifestRaw = fs.readFileSync(path.resolve('public/manifest.webmanifest'), 'utf-8');
    const manifest = JSON.parse(manifestRaw) as Record<string, unknown>;
    assert.equal(manifest.id, '/');
    assert.equal(manifest.start_url, '/');
    assert.equal(manifest.scope, '/');
    assert.equal(manifest.display, 'standalone');
    assert.equal(typeof manifest.short_name, 'string');
    assert.ok(String(manifest.short_name).length <= 12);
    assert.equal(typeof manifest.dir, 'string');
    assert.equal(typeof manifest.lang, 'string');
    assert.equal(manifest.prefer_related_applications, false);

    const icons = manifest.icons as Array<{ src: string; sizes: string; purpose: string; type: string }>;
    assert.ok(icons.some((i) => i.sizes === '192x192' && i.purpose === 'any'));
    assert.ok(icons.some((i) => i.sizes === '512x512' && i.purpose === 'any'));
    assert.ok(icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
    assert.ok(icons.every((i) => i.purpose !== 'any maskable'));
    for (const ic of icons) {
      assert.equal(fs.existsSync(path.resolve('public', ic.src.replace(/^\//, ''))), true);
    }

    const screenshots = manifest.screenshots as Array<{ src: string; sizes: string; form_factor: string }>;
    assert.ok(screenshots.some((s) => s.form_factor === 'wide' && s.sizes === '1376x768'));
    assert.ok(screenshots.some((s) => s.form_factor === 'narrow' && s.sizes === '720x1280'));
    for (const sc of screenshots) {
      assert.equal(fs.existsSync(path.resolve('public', sc.src.replace(/^\//, ''))), true);
    }

    assert.equal(fs.existsSync(path.resolve('public/offline.html')), true);
    assert.equal(fs.existsSync(path.resolve('public/.well-known/assetlinks.json')), true);
    const indexHtml = fs.readFileSync(path.resolve('index.html'), 'utf-8');
    assert.match(indexHtml, /<link\s+rel=["']manifest["']\s+href=["']\/manifest\.webmanifest["']/i);
  });

  console.log(`\nAll ${passed} tests passed!`);
}

run()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Test failed:', err);
    process.exit(1);
  });
