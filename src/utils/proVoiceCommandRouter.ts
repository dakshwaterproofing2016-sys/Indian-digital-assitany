import type { AppView, ChatMode, DialectTone } from '../types/aether';
import type { SuiteAppCategory, SuiteAppId } from '../components/GoogleAppsSuiteView';
import {
  parseVoiceKhataFromText,
  parseVoiceNoteOrTaskFromText,
  parseVoiceReminderFromText,
  type VoiceKhataPayload,
  type VoiceNoteTaskPayload,
  type VoiceReminderPayload,
} from './voiceFeatureActions';

import type { PermissionKey } from './permissionsStore';
import { extractFirstUrlFromText } from './universalLinkClient';

export type ProVoiceAction =
  | { type: 'switch_normal' }
  | { type: 'stop_speaking' }
  | { type: 'pause_listening' }
  | { type: 'open_home' }
  | { type: 'go_back' }
  | { type: 'new_chat' }
  | { type: 'clear_chat' }
  | { type: 'open_profile' }
  | { type: 'open_chats_drawer' }
  | { type: 'open_reminders' }
  | { type: 'open_voice_call' }
  | { type: 'open_command_palette' }
  | { type: 'open_diagnostics' }
  | { type: 'open_pin_setup' }
  | { type: 'open_rewards' }
  | { type: 'export_chat' }
  | { type: 'copy_last_answer' }
  | { type: 'share_chat' }
  | { type: 'improve_prompt' }
  | { type: 'read_last_answer' }
  | { type: 'scroll_page'; direction: 'up' | 'down' | 'top' | 'bottom' }
  | { type: 'toggle_web_search'; enabled: boolean }
  | { type: 'toggle_privacy_lock'; enabled: boolean }
  | { type: 'toggle_compare'; enabled: boolean }
  | { type: 'compare_last_3x' }
  | { type: 'compare_last_with_target'; target: string }
  | { type: 'toggle_theme'; theme: 'dark' | 'light' }
  | { type: 'toggle_music'; play: boolean }
  | { type: 'set_language'; language: string; label: string }
  | { type: 'set_tone'; tone: DialectTone; label: string }
  | { type: 'open_view'; view: AppView; label: string }
  | { type: 'open_apps_hub'; label: string }
  | { type: 'open_apps_category'; category: SuiteAppCategory; label: string }
  | { type: 'open_app_feature'; appId: SuiteAppId; label: string }
  | { type: 'open_app_url'; url: string }
  | { type: 'set_hero_mode'; mode: ChatMode; label: string }
  | { type: 'voice_khata_entry'; payload: VoiceKhataPayload }
  | { type: 'voice_add_reminder'; payload: VoiceReminderPayload }
  | { type: 'voice_add_note_task'; payload: VoiceNoteTaskPayload }
  | { type: 'open_promote_kit' }
  | { type: 'toggle_auto_interrupt'; enabled: boolean }
  | { type: 'open_camera'; mediaKind?: 'photo' | 'video' }
  | { type: 'open_gallery' }
  | { type: 'open_upload_chooser' }
  | { type: 'set_permission'; permission: PermissionKey; enabled: boolean; label: string }
  | { type: 'set_profile_name'; name: string }
  | {
      type: 'studio_voice_command';
      command:
        | 'timer_start'
        | 'timer_pause'
        | 'timer_reset'
        | 'gst_set'
        | 'translate_text'
        | 'translate_swap'
        | 'translate_speak'
        | 'maps_route'
        | 'maps_search'
        | 'photo_generate'
        | 'video_generate'
        | 'studio_tab'
        | 'writer_draft'
        | 'writer_copy'
        | 'trip_add_expense'
        | 'trip_tab'
        | 'khata_tab';
      amount?: number;
      rate?: number;
      text?: string;
      tab?: string;
      label: string;
    }
  | { type: 'search_bar_query'; query: string; compare3x?: boolean; mode?: ChatMode };

const OPEN_VERB_RE =
  /\b(kholo|khole|khol|kholna|khol\s+do|open|chalu|start|dikhao|dikha|show|le\s+chalo|jao|aao|aa\s+jao|chalao|lagao|switch\s+to|go\s+to|launch|section\s+me|feature\s+me|tab\s+me)\b/i;

const FEATURE_PATTERNS: Array<{ appId: SuiteAppId; label: string; patterns: RegExp[] }> = [
  {
    appId: 'mera_din',
    label: 'Mera Din Brief & Trackers',
    patterns: [
      /\b(mera\s*din|morning\s*brief(?:ing)?|subah\s*ka\s*brief|cricket\s*(?:score|tracker)|exam\s*(?:tracker|alert)|sarkari\s*result\s*tracker)\b/i,
    ],
  },
  {
    appId: 'rail_yatra',
    label: 'Rail Yatra & Station Alarm',
    patterns: [
      /\b(rail\s*yatra|train\s*(?:status|running|tracker)|station\s*(?:alarm|jagao)|wake\s*up\s*alarm)\b/i,
    ],
  },
  {
    appId: 'expiry_vault',
    label: 'Expiry & Warranty Vault',
    patterns: [
      /\b(expiry\s*vault|warranty\s*(?:tracker|vault)|insurance\s*expiry|bill\s*expiry|recharge\s*expiry)\b/i,
    ],
  },
  {
    appId: 'link_maker',
    label: 'Universal Link & App Runner',
    patterns: [
      /\b(link\s*(?:maker|studio|banao|generator)|universal\s*link|app\s*runner|url\s*runner|kisi\s*bhi\s*chij\s*ka\s*link)\b/i,
    ],
  },
  {
    appId: 'watch_learn',
    label: 'Watch & Learn Video Hub',
    patterns: [
      /\b(watch\s*(?:&|and)?\s*learn|video\s*hub|video\s*learning)\b/i,
    ],
  },
  {
    appId: 'photo_vault',
    label: 'Smart Photo & OCR Vault',
    patterns: [
      /\b(photo\s*vault|ocr\s*vault|smart\s*photo\s*vault|bills?\s*vault|document\s*vault)\b/i,
    ],
  },
  {
    appId: 'pdf_image_studio',
    label: 'PDF, Photo Compress & QR Studio',
    patterns: [
      /\b(pdf\s*(?:tool|studio|maker|compress|feature|section)|photo\s*compress|image\s*compress|passport\s*photo|qr\s*(?:code|maker|studio)|photos?\s*to\s*pdf)\b/i,
    ],
  },
  {
    appId: 'code_lab',
    label: 'Code, JSON & Regex Lab',
    patterns: [/\b(code\s*(?:lab|studio|doctor|helper|feature|section)|json\s*formatter|regex\s*tester)\b/i],
  },
  {
    appId: 'voice_security',
    label: 'INDIA Assistant & 3-Step Voice Auth',
    patterns: [
      /\b(india\s*assistant|register\s*(?:my\s*)?voice|voice\s*(?:security|biometric|identity|lock|profile|test\s*center)|anti-?spoof|apni\s*aawaz\s*register)\b/i,
    ],
  },
  {
    appId: 'creative_studio',
    label: 'AI Creative Studio',
    patterns: [/\b(creative\s*studio|poster\s*maker|logo\s*designer|thumbnail\s*maker|background\s*remov|upscale|old\s*photo\s*restore)\b/i],
  },
  {
    appId: 'writing_studio',
    label: 'AI Writing Studio',
    patterns: [/\b(writing\s*studio|essay\s*writer|story\s*writer|grammar\s*checker|paraphraser|research\s*assistant)\b/i],
  },
  {
    appId: 'smart_writer',
    label: 'Email, Letter & WhatsApp Writer',
    patterns: [/\b(smart\s*writer|email\s*writer|letter\s*writer|whatsapp\s*writer|application\s*writer)\b/i],
  },
  {
    appId: 'fitness_diet',
    label: 'Desi Diet & Calorie Studio',
    patterns: [
      /\b(diet\s*(?:studio|plan|feature|section)?|calorie\s*(?:counter|studio|tracker)?|fitness\s*(?:studio|feature)|workout\s*studio|bmi\s*calculator)\b/i,
    ],
  },
  {
    appId: 'memory_vault',
    label: 'AI Memory & Docs Vault',
    patterns: [/\b(memory\s*vault|docs?\s*vault|ai\s*memory)\b/i],
  },
  {
    appId: 'app_builder',
    label: 'INDIA App Studio',
    patterns: [/\b(app\s*builder|mini\s*app\s*studio|web\s*builder|app\s*studio)\b/i],
  },
  {
    appId: 'community_apps',
    label: 'Community App Store',
    patterns: [/\b(community\s*apps?|app\s*store)\b/i],
  },
  {
    appId: 'family_room',
    label: 'Live Family & Friends Room',
    patterns: [/\b(family\s*room|friends?\s*room|group\s*chat\s*room|parivar\s*(?:chat|room))\b/i],
  },
  {
    appId: 'dukaan_poster',
    label: 'Dukaan Poster & UPI QR',
    patterns: [/\b(dukaan\s*poster|dukaan\s*ka\s*poster|sale\s*poster|offer\s*poster|upi\s*qr\s*poster)\b/i],
  },
  {
    appId: 'mock_interview',
    label: 'Live Mock Interview Coach',
    patterns: [/\b(mock\s*interview|interview\s*coach|interview\s*practice)\b/i],
  },
  {
    appId: 'audio_summary',
    label: 'Audio & Voice Note Summary',
    patterns: [/\b(audio\s*summary|voice\s*note\s*summary)\b/i],
  },
  {
    appId: 'wealth_tax',
    label: 'Tax, SIP & EMI Planner',
    patterns: [/\b(tax\s*planner|income\s*tax|sip\s*planner|emi\s*planner|wealth\s*planner)\b/i],
  },
  {
    appId: 'city_pulse',
    label: 'Mausam, AQI & Mandi Pulse',
    patterns: [/\b(city\s*pulse|mausam\s*(?:app|feature|section)?|aqi\s*(?:app|check)|mandi\s*bhav\s*(?:app|feature)?)\b/i],
  },
  {
    appId: 'desi_music',
    label: 'Desi Beat, Tabla & Tanpura',
    patterns: [/\b(desi\s*music|music\s*studio|tabla|tanpura|sitar)\b/i],
  },
  {
    appId: 'kisan_fasal',
    label: 'Kisan Fasal & Crop Doctor',
    patterns: [/\b(kisan\s*(?:fasal|app|doctor|section|feature)?|crop\s*doctor|fasal\s*(?:doctor|check)|kheti\s*(?:app|madad))\b/i],
  },
  {
    appId: 'puja_checklist',
    label: 'Puja & Vivah Checklist',
    patterns: [/\b(puja\s*(?:checklist|app|feature|saman)?|vivah\s*checklist|shadi\s*checklist)\b/i],
  },
  {
    appId: 'ai_experts',
    label: 'Custom AI Experts',
    patterns: [/\b(ai\s*experts?|custom\s*experts?|expert\s*studio)\b/i],
  },
  {
    appId: 'doc_analyzer',
    label: 'PDF & Statement Analyzer',
    patterns: [/\b(doc\s*analyzer|statement\s*analyzer|pdf\s*analyzer|bank\s*statement)\b/i],
  },
  {
    appId: 'resume_maker',
    label: 'Resume, Biodata & Card',
    patterns: [/\b(resume\s*(?:maker|studio|feature)?|biodata\s*(?:maker|feature)?|visiting\s*card)\b/i],
  },
  {
    appId: 'creator_kit',
    label: 'Reels Viral Creator Kit',
    patterns: [/\b(creator\s*kit|reels?\s*kit|teleprompter|viral\s*hooks?)\b/i],
  },
  {
    appId: 'trip_split',
    label: 'Trip Plan & Kharch Split',
    patterns: [/\b(trip\s*split|trip\s*planner|kharch\s*split|yatra\s*plan)\b/i],
  },
  {
    appId: 'receipt_scanner',
    label: 'Bill & Receipt Scanner',
    patterns: [/\b(receipt\s*scanner|bill\s*scanner)\b/i],
  },
  {
    appId: 'kids_zone',
    label: 'Kids Safe Zone',
    patterns: [/\b(kids?\s*(?:safe\s*)?zone|bacchon\s*ka\s*(?:zone|app|section)|bacho\s*ka)\b/i],
  },
  {
    appId: 'direct_video',
    label: 'Direct Video (.mp4)',
    patterns: [/\b(direct\s*video|video\s*maker|video\s*editor|mp4\s*studio)\b/i],
  },
  {
    appId: 'photo_video',
    label: 'Text se Photo & Video',
    patterns: [/\b(image\s*generator|photo\s*studio|photo\s*video\s*studio|hd\s*photo\s*studio)\b/i],
  },
  {
    appId: 'video_ad',
    label: 'INDIA Ad Studio',
    patterns: [/\b(ad\s*studio|video\s*ad\s*studio)\b/i],
  },
  {
    appId: 'scam_shield',
    label: 'Suraksha Scam Shield',
    patterns: [/\b(scam\s*shield|scam\s*check|fraud\s*check|suraksha\s*kavach|cyber\s*shield)\b/i],
  },
  {
    appId: 'khatabook',
    label: 'Dukaan Khatabook',
    patterns: [/\b(khatabook|dukaan\s*khata|udhaar\s*khata|hisab\s*kitab)\b/i],
  },
  {
    appId: 'exam_mentor',
    label: 'Student & Exam Mentor',
    patterns: [/\b(exam\s*mentor|student\s*mentor|upsc\s*mentor|ssc\s*mentor)\b/i],
  },
  {
    appId: 'sos_safety',
    label: 'Emergency SOS (112)',
    patterns: [/\b(emergency\s*sos|sos\s*safety|112\s*help|police\s*sos)\b/i],
  },
  {
    appId: 'panchang_cards',
    label: 'Panchang & Cards',
    patterns: [/\b(panchang|choghadiya|shubh\s*muhurat|greeting\s*cards?|aaj\s*ka\s*panchang)\b/i],
  },
  {
    appId: 'gov_utility',
    label: 'Govt, Rail & Forms Hub',
    patterns: [/\b(gov(?:t)?\s*hub|sarkari\s*(?:forms?|hub|yojana)|irctc\s*hub|digilocker|pnr\s*hub)\b/i],
  },
  {
    appId: 'offline_bharat',
    label: 'Offline Bharat (Lite)',
    patterns: [/\b(offline\s*bharat|calculator\s*(?:app|feature)|unit\s*converter|bigha\s*converter|zameen\s*nap)\b/i],
  },
  {
    appId: 'health_architect',
    label: 'Life & Health Architect',
    patterns: [/\b(health\s*architect|wellness\s*studio|smartwatch\s*sync)\b/i],
  },
  {
    appId: 'edge_ai',
    label: 'Swadeshi Lock-in-Device',
    patterns: [/\b(edge\s*ai|swadeshi\s*lock|privacy\s*lock\s*studio)\b/i],
  },
  {
    appId: 'translate',
    label: 'INDIA Translate',
    patterns: [/\b(india\s*translate|translator\s*(?:app|feature)|translate\s*studio|bhasha\s*anuvad)\b/i],
  },
  {
    appId: 'maps',
    label: 'INDIA Maps',
    patterns: [/\b(india\s*maps|maps\s*(?:app|section|feature)|naksha)\b/i],
  },
  {
    appId: 'lens',
    label: 'INDIA Lens',
    patterns: [/\b(india\s*lens|camera\s*lens|lens\s*feature)\b/i],
  },
  {
    appId: 'news',
    label: 'INDIA News',
    patterns: [/\b(india\s*news|news\s*(?:app|section|studio)|taza\s*khabar|samachar)\b/i],
  },
  {
    appId: 'docs',
    label: 'INDIA Docs',
    patterns: [/\b(india\s*docs|docs\s*(?:app|feature)|document\s*editor)\b/i],
  },
  {
    appId: 'sheets',
    label: 'INDIA Sheets',
    patterns: [/\b(india\s*sheets|sheets\s*(?:app|feature)|spreadsheet)\b/i],
  },
  {
    appId: 'slides',
    label: 'INDIA Slides',
    patterns: [/\b(india\s*slides|slides\s*(?:app|feature)|presentation\s*studio|ppt\s*maker)\b/i],
  },
  {
    appId: 'keep_tasks',
    label: 'INDIA Keep & Tasks',
    patterns: [/\b(india\s*keep|keep\s*notes|notes?\s*(?:app|section|feature)|tasks?\s*(?:app|section|feature))\b/i],
  },
  {
    appId: 'calendar',
    label: 'INDIA Calendar',
    patterns: [/\b(india\s*calendar|calendar\s*(?:app|section|feature))\b/i],
  },
  {
    appId: 'youtube',
    label: 'INDIA Video & Web',
    patterns: [/\b(youtube\s*(?:app|summarizer|web)|video\s*summarizer)\b/i],
  },
];

const LANGUAGE_COMMANDS: Array<{ language: string; label: string; pattern: RegExp }> = [
  { language: 'hi', label: 'Hindi', pattern: /\b(hindi|हिन्दी)\s*(?:me|mein|language|bhasha)?\s*(?:bolo|bol|baat\s*karo|set|karo|lagao|switch)?\b/i },
  { language: 'hinglish', label: 'Hinglish', pattern: /\b(hinglish)\s*(?:me|mein|language)?\s*(?:bolo|bol|baat\s*karo|set|karo|lagao|switch)?\b/i },
  { language: 'en', label: 'English', pattern: /\b(english|angrezi)\s*(?:me|mein|language)?\s*(?:bolo|bol|baat\s*karo|set|karo|lagao|switch)?\b/i },
  { language: 'bhojpuri', label: 'Bhojpuri', pattern: /\b(bhojpuri|भोजपुरी)\s*(?:me|mein|language)?\s*(?:bolo|bol|baat\s*karo|set|karo|lagao|switch)?\b/i },
  { language: 'haryanvi', label: 'Haryanvi', pattern: /\b(haryanvi|हरियाणवी)\s*(?:me|mein|language)?\s*(?:bolo|bol|baat\s*karo|set|karo|lagao|switch)?\b/i },
  { language: 'maithili', label: 'Maithili', pattern: /\b(maithili|मैथिली)\s*(?:me|mein|language)?\s*(?:bolo|bol|baat\s*karo|set|karo|lagao|switch)?\b/i },
  { language: 'marathi', label: 'Marathi', pattern: /\b(marathi|मराठी)\s*(?:me|mein|language)?\s*(?:bolo|bol|baat\s*karo|set|karo|lagao|switch)?\b/i },
  { language: 'punjabi', label: 'Punjabi', pattern: /\b(punjabi|ਪੰਜਾਬੀ)\s*(?:me|mein|language)?\s*(?:bolo|bol|baat\s*karo|set|karo|lagao|switch)?\b/i },
  { language: 'gujarati', label: 'Gujarati', pattern: /\b(gujarati|ગુજરાતી)\s*(?:me|mein|language)?\s*(?:bolo|bol|baat\s*karo|set|karo|lagao|switch)?\b/i },
  { language: 'bengali', label: 'Bengali', pattern: /\b(bengali|bangla|বাংলা)\s*(?:me|mein|language)?\s*(?:bolo|bol|baat\s*karo|set|karo|lagao|switch)?\b/i },
  { language: 'tamil', label: 'Tamil', pattern: /\b(tamil|தமிழ்)\s*(?:me|mein|language)?\s*(?:bolo|bol|baat\s*karo|set|karo|lagao|switch)?\b/i },
  { language: 'rajasthani', label: 'Rajasthani', pattern: /\b(rajasthani|marwari)\s*(?:me|mein|language)?\s*(?:bolo|bol|baat\s*karo|set|karo|lagao|switch)?\b/i },
  { language: 'mirror', label: 'Auto Mirror', pattern: /\b(mirror\s*(?:language|mode)|auto\s*language)\b/i },
];

function stripSearchWrapperPhrases(text: string): string {
  // Preserve "X search karo aur isse Y se 3x compare karo" -> "X vs Y"
  const dualMatch = text.match(
    /^(?:please\s+|bhai\s+|india\s+)?(?:search\s*bar\s*(?:me|mein|par|pe)\s*)?(?:likh\s*(?:do|kar)\s*)?(.+?)\s*(?:search\s*(?:karo|karein|kar\s+do)|batao)?\s*(?:aur|and|phir|fir)\s+(?:isse|ise|isey|isko|is\s+ko|this)\s+(.+?)\s+(?:se|with|ke\s+sath|ke\s+saath)\s*(?:3\s*x|three\s*x)?\s*(?:compare|tulna).*$/i
  );
  if (dualMatch?.[1] && dualMatch?.[2]) {
    const left = dualMatch[1]
      .replace(/^(?:search\s*bar\s*(?:me|mein|par|pe)\s*)?(?:likh\s*(?:do|kar)\s*)?/i, '')
      .trim();
    const right = dualMatch[2].trim();
    if (left.length >= 2 && right.length >= 2 && !/^(kisi\s+aur|someone\s+else|any)$/i.test(right)) {
      return `${left} vs ${right}`;
    }
  }

  return text
    .replace(/^(?:please\s+|bhai\s+|india\s+)?(?:search\s*bar\s*(?:me|mein|par|pe)\s*)/i, '')
    .replace(/^(?:likh\s*(?:do|kar|karo)\s+)/i, '')
    .replace(/\b(?:aur|and|phir|fir)?\s*(?:isse|ise|isey|is\s+ko|isko|this)?\s*(?:3\s*x|three\s*x)?\s*(?:compare|tulna)\s*(?:ye|karo|karein|karke\s*batao|bhi\s*karo|se|kisi\s+aur\s+se|kar\s+do)?.*$/i, '')
    .replace(/\s*(?:search\s*bar\s*(?:me|mein|par|pe)\s*)?(?:(?:aur\s+)?search\s*(?:karo|karein|kar\s+do)|likh\s*(?:do|kar|karo)|dalo|daal\s+do|type\s*(?:karo|kar\s+do)|batao|bata\s+do)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectCreativeModeFromVoiceQuery(text: string): ChatMode | undefined {
  const lower = text.toLowerCase();
  if (/\b(app|website|calculator|game|tool)\b.*\b(banao|bana\s+do|build|create|make)\b|\b(build\s+(?:an?\s+)?app|app\s+banao)\b/i.test(lower)) {
    return 'build_app';
  }
  if (/\b(video|reel|mp4)\b.*\b(banao|bana\s+do|generate|create|make)\b|\b(banao|generate|create)\b.*\b(video|reel|mp4)\b/i.test(lower)) {
    return 'video';
  }
  if (/\b(photo|image|tasveer|wallpaper|pic|poster)\b.*\b(banao|bana\s+do|generate|create|make|draw)\b|\b(banao|generate|create|draw)\b.*\b(photo|image|tasveer|wallpaper)\b/i.test(lower)) {
    return 'photo';
  }
  if (/\b(deep\s*research|vistaar\s*se\s*research)\b/i.test(lower)) {
    return 'research';
  }
  if (/\b(live\s*news|aaj\s*ka\s*weather|mausam\s*kaisa|pnr\s*status|live\s*score)\b/i.test(lower)) {
    return 'search';
  }
  return undefined;
}

export function isLikelyProNavigationOrCommand(rawText: string): boolean {
  const lower = rawText.trim().toLowerCase();
  if (!lower) return false;
  return (
    OPEN_VERB_RE.test(lower) ||
    /\b(section|feature|tab|wala|wali|compare|3x|3\s*x|search\s*bar|export|copy|share|scroll|back|peeche|pichhe|wapas|privacy|language|bhasha|hindi|hinglish|bhojpuri|english|improve|pin\s*lock|reward|streak|khata|khatabook|udhaar|udhar|jama|reminder|alarm|note|task)\b/i.test(
      lower
    )
  );
}

export function resolveProIndiaVoiceIntent(rawText: string): ProVoiceAction | null {
  const text = rawText.trim();
  if (text.length < 2) return null;
  const lower = text.toLowerCase();

  // Direct App URL Runner voice/paste command ("ye app chalao https://...")
  const urlInVoice = extractFirstUrlFromText(text);
  if (
    urlInVoice &&
    /\b(ye\s+app\s+chalao|app\s+chalao|chalao|run\s+app|open\s+app|launch\s+app|kholo)\b/i.test(lower)
  ) {
    return { type: 'open_app_url', url: urlInVoice };
  }

  // Direct playback / mode commands
  if (/\b(normal\s+mode|switch\s+to\s+normal|pro\s+mode\s+band|pro\s+india\s+band|voice\s+mode\s+band)\b/i.test(lower)) {
    return { type: 'switch_normal' };
  }
  if (
    /^(?:chup|chup\s+ho\s+jao|stop\s+speaking|padhna\s+band|awaz\s+band|mute\s+karo|silent)$/i.test(lower) ||
    /\b(padhna\s+band\s+karo|bolna\s+band\s+karo|stop\s+reading)\b/i.test(lower)
  ) {
    return { type: 'stop_speaking' };
  }
  if (/^(?:pause|pause\s+listening|sunna\s+band|mic\s+band|ruko)$/i.test(lower)) {
    return { type: 'pause_listening' };
  }
  if (/\b(app\s+ko\s+famous|app\s+promote|promote\s+kit|apne\s+app\s+ka\s+ad|mere\s+app\s+ka\s+ad|share\s+poster|famous\s+karo)\b/i.test(lower)) {
    return { type: 'open_promote_kit' };
  }

  // Page scrolling & back navigation
  if (/^(?:back|go\s+back|peeche\s+jao|pichhe\s+jao|wapas\s+jao|piche\s+jao|close\s+this\s+app|band\s+karo)$/i.test(lower)) {
    return { type: 'go_back' };
  }
  if (/\b(sabse\s+niche|bottom\s+pe|scroll\s+(?:to\s+)?bottom)\b/i.test(lower)) {
    return { type: 'scroll_page', direction: 'bottom' };
  }
  if (/\b(sabse\s+upar|top\s+pe|scroll\s+(?:to\s+)?top)\b/i.test(lower)) {
    return { type: 'scroll_page', direction: 'top' };
  }
  if (/\b(niche\s+scroll|scroll\s+down|thoda\s+niche|page\s+niche)\b/i.test(lower)) {
    return { type: 'scroll_page', direction: 'down' };
  }
  if (/\b(upar\s+scroll|scroll\s+up|thoda\s+upar|page\s+upar)\b/i.test(lower)) {
    return { type: 'scroll_page', direction: 'up' };
  }

  // Language & Tone commands
  if (/\b(bolo|bol|language|bhasha|set|karo|lagao|switch)\b/i.test(lower) && text.split(/\s+/).length <= 6) {
    for (const lang of LANGUAGE_COMMANDS) {
      if (lang.pattern.test(lower)) {
        return { type: 'set_language', language: lang.language, label: lang.label };
      }
    }
  }
  if (/\b(dost\s*(?:mode|tone)|apna\s*yaar\s*(?:mode|tone))\b/i.test(lower)) {
    return { type: 'set_tone', tone: 'dost', label: 'Apna Dost' };
  }
  if (/\b(formal\s*(?:mode|tone)|respectful\s*tone)\b/i.test(lower)) {
    return { type: 'set_tone', tone: 'formal', label: 'Formal' };
  }

  // Privacy Lock & Auto-Interrupt commands
  if (/\b(privacy\s*lock|zero\s*cloud\s*lock|lock\s*in\s*device)\s*(on|chalu|enable|lagao)\b/i.test(lower)) {
    return { type: 'toggle_privacy_lock', enabled: true };
  }
  if (/\b(privacy\s*lock|zero\s*cloud\s*lock|lock\s*in\s*device)\s*(off|band|disable|hatao)\b/i.test(lower)) {
    return { type: 'toggle_privacy_lock', enabled: false };
  }
  if (/\b(auto\s*interrupt|hands?\s*free\s*interrupt)\s*(on|chalu|enable|lagao)\b/i.test(lower)) {
    return { type: 'toggle_auto_interrupt', enabled: true };
  }
  if (/\b(auto\s*interrupt|hands?\s*free\s*interrupt)\s*(off|band|disable|hatao)\b/i.test(lower)) {
    return { type: 'toggle_auto_interrupt', enabled: false };
  }

  // Camera, Gallery, PDF Upload & Permissions / Profile Rename commands
  const permActionMatch = text.match(
    /\b(camera|mic|microphone|gallery|photos?\s*gallery|location|gps|notifications?|alerts?)\s*(?:permission|access)?\s*(on|chalu|enable|allow|off|band|disable|rok)\b/i
  );
  if (permActionMatch) {
    const rawPerm = permActionMatch[1].toLowerCase();
    const enabled = /^(on|chalu|enable|allow)$/i.test(permActionMatch[2]);
    const permission: PermissionKey = rawPerm.includes('camera')
      ? 'camera'
      : rawPerm.includes('mic')
      ? 'microphone'
      : rawPerm.includes('gallery') || rawPerm.includes('photo')
      ? 'gallery'
      : rawPerm.includes('location') || rawPerm.includes('gps')
      ? 'location'
      : 'notifications';
    const labelMap: Record<PermissionKey, string> = {
      microphone: 'Microphone',
      camera: 'Camera',
      gallery: 'Phone Gallery',
      location: 'Location (GPS)',
      notifications: 'Notifications',
    };
    return {
      type: 'set_permission',
      permission,
      enabled,
      label: labelMap[permission],
    };
  }

  const renameMatch = text.match(
    /^(?:mera\s+naam|my\s+name|profile\s+name)\s+(?:badal\s*kar|change\s*(?:kar\s*ke)?|set\s*(?:kar\s*ke)?)?\s*(.+?)\s+(?:rakho|rakh\s+do|kar\s+do|set\s+karo|karo|save\s+karo)$/i
  );
  if (renameMatch?.[1] && renameMatch[1].trim().length >= 2 && renameMatch[1].trim().length <= 50) {
    return {
      type: 'set_profile_name',
      name: renameMatch[1].trim(),
    };
  }

  if (/\b(camera|cam)\b/i.test(lower) && /\b(kholo|open|chalu|khincho|click|record|upload|photo|video)\b/i.test(lower)) {
    return {
      type: 'open_camera',
      mediaKind: /\b(video|record)\b/i.test(lower) ? 'video' : 'photo',
    };
  }
  if (/\b(phone\s*ki\s*gallery|gallery)\b/i.test(lower) && /\b(kholo|open|upload|se|select|bhejo)\b/i.test(lower)) {
    return { type: 'open_gallery' };
  }
  if (/\b(pdf|photo|video|file|document)\s*(?:upload|attach|bhejo)\s*(?:karo|karein|kholo)?\b/i.test(lower)) {
    return { type: 'open_upload_chooser' };
  }

  // Live Studio & Daily Tool Voice Actions (Timer, GST, Translate, Maps, Photo/Video, Smart Writer, Trip Split, Khatabook)
  if (/\b(timer|pomodoro)\s*(start|chalu|shuru|karo)\b/i.test(lower)) {
    return { type: 'studio_voice_command', command: 'timer_start', label: 'Focus Timer started' };
  }
  if (/\b(timer|pomodoro)\s*(pause|roko|band|stop)\b/i.test(lower)) {
    return { type: 'studio_voice_command', command: 'timer_pause', label: 'Focus Timer paused' };
  }
  if (/\b(timer|pomodoro)\s*(reset|zero|dubara)\b/i.test(lower)) {
    return { type: 'studio_voice_command', command: 'timer_reset', label: 'Focus Timer reset' };
  }
  if (/\bgst\b.*\b(\d+)\b.*\b(daalo|dalo|likho|set|calculate)\b/i.test(lower)) {
    const numMatch = lower.match(/\b(\d+)\b/);
    if (numMatch) {
      return {
        type: 'studio_voice_command',
        command: 'gst_set',
        amount: Number(numMatch[1]),
        label: `GST ₹${numMatch[1]}`,
      };
    }
  }

  const translateVoiceMatch = text.match(/^(?:translate\s*(?:karo|karein|to)?|anuvad\s*(?:karo|karein)?)\s+(.+)$/i);
  if (translateVoiceMatch?.[1] && translateVoiceMatch[1].trim().length >= 2) {
    return {
      type: 'studio_voice_command',
      command: 'translate_text',
      text: translateVoiceMatch[1].trim(),
      label: `Translating "${translateVoiceMatch[1].trim().slice(0, 28)}"`,
    };
  }
  if (/\b(language|bhasha)\s*(swap|ulta|badlo)\b/i.test(lower)) {
    return { type: 'studio_voice_command', command: 'translate_swap', label: 'Languages swapped' };
  }

  const mapsRouteMatch = text.match(
    /^(?:(.+?)\s+(?:ka|ke|ki)\s+(?:rasta|route|directions?)\s+(?:dikhao|batao|bata|nikalo|kholo)|(?:route|directions?)\s+(?:dikhao|to)\s+(.+))$/i
  );
  const routeTarget = (mapsRouteMatch?.[1] || mapsRouteMatch?.[2] || '').trim();
  if (routeTarget.length >= 2) {
    return {
      type: 'studio_voice_command',
      command: 'maps_route',
      text: routeTarget,
      label: `Route to ${routeTarget}`,
    };
  }

  const studioPhotoMatch = text.match(
    /^(?:studio\s+me\s+|photo\s+studio\s+me\s+)?(.+?)\s+(?:ki|ka)?\s*(?:hd\s+)?(?:photo|tasveer|image)\s+(?:studio\s+me\s+)?(?:banao|generate\s*karo|bana\s*do)$/i
  );
  if (studioPhotoMatch?.[1] && /\bstudio\b/i.test(lower)) {
    return {
      type: 'studio_voice_command',
      command: 'photo_generate',
      text: studioPhotoMatch[1].trim(),
      label: `Photo Studio: ${studioPhotoMatch[1].trim().slice(0, 28)}`,
    };
  }

  const studioVideoMatch = text.match(
    /^(?:studio\s+me\s+|video\s+studio\s+me\s+)?(.+?)\s+(?:ki|ka)?\s*(?:mp4\s+)?(?:video|reel)\s+(?:studio\s+me\s+)?(?:banao|generate\s*karo|bana\s*do)$/i
  );
  if (studioVideoMatch?.[1] && /\bstudio\b/i.test(lower)) {
    return {
      type: 'studio_voice_command',
      command: 'video_generate',
      text: studioVideoMatch[1].trim(),
      label: `Video Studio: ${studioVideoMatch[1].trim().slice(0, 28)}`,
    };
  }

  const writerMatch = text.match(
    /^(?:smart\s+writer\s+me\s+)?(.+?)\s+(?:ka|ke|ki|par)?\s*(?:email|letter|patra|application|whatsapp\s+message)\s+(?:likho|draft\s*karo|banao)$/i
  );
  if (writerMatch?.[1] && writerMatch[1].trim().length >= 3) {
    return {
      type: 'studio_voice_command',
      command: 'writer_draft',
      text: writerMatch[1].trim(),
      label: `Drafting letter: ${writerMatch[1].trim().slice(0, 28)}`,
    };
  }

  const tripExpMatch = text.match(
    /^trip\s*(?:me|mein)?\s*(?:(.+?)\s+(?:ke|ka|par)?\s*)?(\d+(?:\.\d+)?)\s*(?:rupaye|rs|₹)?\s*(?:kharch|expense)?\s*(?:likho|add\s*karo|jodo|dalo)$/i
  );
  if (tripExpMatch?.[2]) {
    const amt = Number(tripExpMatch[2]);
    if (Number.isFinite(amt) && amt > 0) {
      return {
        type: 'studio_voice_command',
        command: 'trip_add_expense',
        text: (tripExpMatch[1] || 'Trip Expense').trim(),
        amount: amt,
        label: `Trip expense ₹${amt}`,
      };
    }
  }

  if (/\b(billing|bill\s*maker)\s*(?:tab|section)?\s*(?:kholo|open)\b/i.test(lower)) {
    return {
      type: 'studio_voice_command',
      command: 'khata_tab',
      tab: 'billing',
      label: 'Opening Dukaan Billing tab',
    };
  }

  // Compare 3x & Search Bar commands
  const mentionsCompare = /\b(3\s*x|three\s*x|compare|tulna)\b/i.test(lower);
  const mentionsSearchBar = /\bsearch\s*bar\b/i.test(lower);

  if (mentionsCompare) {
    if (/^(?:3\s*x\s*compare|compare\s*mode|3\s*style\s*compare)\s*(?:on|chalu|kholo|start|enable)?$/i.test(lower)) {
      return { type: 'toggle_compare', enabled: true };
    }
    if (/\b(compare|3\s*x\s*compare)\s*(?:off|band|disable)\b/i.test(lower)) {
      return { type: 'toggle_compare', enabled: false };
    }

    // "isse ChatGPT se 3x compare karo" -> combine previous user topic + "vs ChatGPT"
    const targetCompareMatch = text.match(
      /^(?:please\s+)?(?:isse|ise|isey|is\s*answer\s*ko|last\s*answer\s*ko|yahi|this)\s+(.+?)\s+(?:se|with|ke\s+sath|ke\s+saath)\s*(?:3\s*x|three\s*x)?\s*(?:compare|tulna)\b/i
    );
    if (
      targetCompareMatch?.[1] &&
      !/^(?:kisi\s+aur|someone\s+else|any)$/i.test(targetCompareMatch[1].trim())
    ) {
      return { type: 'compare_last_with_target', target: targetCompareMatch[1].trim() };
    }

    if (
      /^(?:please\s+)?(?:isse|ise|isey|is\s*answer\s*ko|last\s*answer\s*ko|yahi|this)?\s*(?:3\s*x\s*)?(?:compare|tulna)\s*(?:ye|karo|karein|kar\s*do|bhi\s*karo|kisi\s+aur\s+se)?$/i.test(
        lower
      )
    ) {
      return { type: 'compare_last_3x' };
    }
    const cleanedCompareQuery = stripSearchWrapperPhrases(text);
    if (cleanedCompareQuery.length >= 2) {
      return {
        type: 'search_bar_query',
        query: cleanedCompareQuery,
        compare3x: true,
        mode: 'chat',
      };
    }
    return { type: 'compare_last_3x' };
  }

  if (mentionsSearchBar) {
    const cleanedQuery = stripSearchWrapperPhrases(text);
    if (cleanedQuery.length >= 2) {
      return {
        type: 'search_bar_query',
        query: cleanedQuery,
        mode: detectCreativeModeFromVoiceQuery(cleanedQuery),
      };
    }
  }

  // Quick utility actions
  if (/\b(answer\s*copy|reply\s*copy|copy\s*(?:last\s*)?(?:answer|reply)|ye\s*jawab\s*copy)\b/i.test(lower)) {
    return { type: 'copy_last_answer' };
  }
  if (/\b(chat\s*share|share\s*(?:this\s*)?chat|link\s*share|answer\s*share)\b/i.test(lower)) {
    return { type: 'share_chat' };
  }
  if (/\b(chat\s*clear|clear\s*chat|chat\s*delete|chat\s*mita)\b/i.test(lower)) {
    return { type: 'clear_chat' };
  }
  if (/\b(export\s*chat|chat\s*(?:export|download)|is\s*chat\s*ko\s*(?:export|save|download))\b/i.test(lower)) {
    return { type: 'export_chat' };
  }
  if (/\b(improve\s*prompt|prompt\s*(?:improve|behtar|accha|sudharo))\b/i.test(lower)) {
    return { type: 'improve_prompt' };
  }
  if (/\b(dubara\s*padho|repeat\s*(?:answer|reply)|fir\s*se\s*sunao|read\s*again|answer\s*padho)\b/i.test(lower)) {
    return { type: 'read_last_answer' };
  }
  if (/\bweb\s*search\s*(?:on|chalu|enable)\b/i.test(lower)) {
    return { type: 'toggle_web_search', enabled: true };
  }
  if (/\bweb\s*search\s*(?:off|band|disable)\b/i.test(lower)) {
    return { type: 'toggle_web_search', enabled: false };
  }

  // Deep in-app voice feature actions (Khatabook udhaar/jama, Smart Reminders, Keep Notes/Tasks)
  const khataParsed = parseVoiceKhataFromText(text);
  if (khataParsed) {
    return { type: 'voice_khata_entry', payload: khataParsed };
  }
  const reminderParsed = parseVoiceReminderFromText(text);
  if (reminderParsed) {
    return { type: 'voice_add_reminder', payload: reminderParsed };
  }
  const noteTaskParsed = parseVoiceNoteOrTaskFromText(text);
  if (noteTaskParsed) {
    return { type: 'voice_add_note_task', payload: noteTaskParsed };
  }

  const hasOpenVerb = OPEN_VERB_RE.test(lower);
  const wordCount = lower.split(/\s+/).length;

  // Match any of the 46+ specific studio features
  if (hasOpenVerb || wordCount <= 4) {
    for (const feat of FEATURE_PATTERNS) {
      if (feat.patterns.some((re) => re.test(lower))) {
        if (hasOpenVerb || !/\b(kya|what|how|kaise|kyu|why|kaun|who)\b/i.test(lower)) {
          return { type: 'open_app_feature', appId: feat.appId, label: feat.label };
        }
      }
    }
  }

  // Apps Hub Category sections
  if (hasOpenVerb || wordCount <= 4) {
    if (/\b(daily\s*india\s*(?:section|category|tab)|india\s*apps\s*category)\b/i.test(lower)) {
      return { type: 'open_apps_category', category: 'india', label: 'Daily India Apps' };
    }
    if (/\b(ai\s*(?:&|and)?\s*create\s*(?:section|category|tab)|create\s*section)\b/i.test(lower)) {
      return { type: 'open_apps_category', category: 'create', label: 'AI & Create Apps' };
    }
    if (/\b(productivity\s*(?:section|category|tab)|work\s*section)\b/i.test(lower)) {
      return { type: 'open_apps_category', category: 'work', label: 'Productivity Apps' };
    }
    if (/\b(space\s*(?:&|and)?\s*explore\s*(?:section|category|tab)|explore\s*section)\b/i.test(lower)) {
      return { type: 'open_apps_category', category: 'explore', label: 'Space & Explore Apps' };
    }
  }

  // Sections & Core Views
  if (
    hasOpenVerb &&
    /\b(apps?\s*(?:section|tab|hub|page|wala|wali|me|mein|studio|all)?|saare\s+apps|sabhi\s+apps|all\s+studios)\b/i.test(lower)
  ) {
    return { type: 'open_apps_hub', label: 'Apps Section' };
  }
  if (/^(?:apps|apps\s+section|app\s+section|all\s+apps|studios)$/i.test(lower)) {
    return { type: 'open_apps_hub', label: 'Apps Section' };
  }

  if (
    (hasOpenVerb && /\b(daily\s*(?:section|tab|tools?|feature)?|pomodoro|gst\s*calc|habit\s*tracker)\b/i.test(lower)) ||
    /^(?:daily|daily\s+tools|daily\s+section)$/i.test(lower)
  ) {
    return { type: 'open_view', view: 'tools', label: 'Daily Tools' };
  }

  if (
    (hasOpenVerb && /\b(telescope|night\s*sky|sky\s*view|taare|sitare)\b/i.test(lower)) ||
    /^(?:telescope|telescope\s+section)$/i.test(lower)
  ) {
    return { type: 'open_view', view: 'telescope', label: 'Telescope' };
  }

  if (
    (hasOpenVerb && /\b(live\s*web\s*section|search\s*(?:section|tab|engine)|web\s*tab)\b/i.test(lower)) ||
    /^(?:search\s+section|live\s+search)$/i.test(lower)
  ) {
    return { type: 'open_view', view: 'search', label: 'Live Search' };
  }

  if (
    (hasOpenVerb && /\b(home|home\s*screen|home\s*page|ghar|mukhya)\b/i.test(lower)) ||
    /^(?:home|home\s+screen|go\s+home)$/i.test(lower)
  ) {
    return { type: 'open_home' };
  }

  if (
    (hasOpenVerb && /\b(new\s*chat|naya\s*chat|fresh\s*chat)\b/i.test(lower)) ||
    /^(?:new\s+chat|naya\s+chat)$/i.test(lower)
  ) {
    return { type: 'new_chat' };
  }

  if (
    (hasOpenVerb && /\b(profile|settings?|account|drawer|menu)\b/i.test(lower)) ||
    /^(?:profile|settings)$/i.test(lower)
  ) {
    return { type: 'open_profile' };
  }

  if (hasOpenVerb && /\b(chat\s*history|purane\s*chats?|saved\s*chats?|chats?\s*section)\b/i.test(lower)) {
    return { type: 'open_chats_drawer' };
  }

  if (hasOpenVerb && /\b(reminders?|alarm|alerts?)\b/i.test(lower)) {
    return { type: 'open_reminders' };
  }

  if (hasOpenVerb && /\b(voice\s*call|live\s*call|voice\s*conversation)\b/i.test(lower)) {
    return { type: 'open_voice_call' };
  }

  if (hasOpenVerb && /\b(quick\s*finder|command\s*palette)\b/i.test(lower)) {
    return { type: 'open_command_palette' };
  }

  if (hasOpenVerb && /\b(pin\s*lock|app\s*lock|password\s*lock)\b/i.test(lower)) {
    return { type: 'open_pin_setup' };
  }

  if (hasOpenVerb && /\b(rewards?|streak|points?|badges?)\b/i.test(lower)) {
    return { type: 'open_rewards' };
  }

  if (hasOpenVerb && /\b(diagnostics|system\s*health)\b/i.test(lower)) {
    return { type: 'open_diagnostics' };
  }

  if (/\b(dark\s*mode|night\s*mode)\b/i.test(lower) && (hasOpenVerb || wordCount <= 4)) {
    return { type: 'toggle_theme', theme: 'dark' };
  }
  if (/\b(light\s*mode|day\s*mode|white\s*theme)\b/i.test(lower) && (hasOpenVerb || wordCount <= 4)) {
    return { type: 'toggle_theme', theme: 'light' };
  }

  if (/\b(welcome\s*music|gaana|music)\b/i.test(lower) && /\b(band|stop|pause|off)\b/i.test(lower)) {
    return { type: 'toggle_music', play: false };
  }
  if (/\b(welcome\s*music)\b/i.test(lower) && /\b(chalao|play|start|on|sunao|kholo)\b/i.test(lower)) {
    return { type: 'toggle_music', play: true };
  }

  // Hero Home quick mode toggles
  if (wordCount <= 4 && /\b(hd\s*photo\s*mode|photo\s*mode)\b/i.test(lower)) {
    return { type: 'set_hero_mode', mode: 'photo', label: 'HD Photo Mode' };
  }
  if (wordCount <= 4 && /\b(mp4\s*video\s*mode|video\s*mode)\b/i.test(lower)) {
    return { type: 'set_hero_mode', mode: 'video', label: 'MP4 Video Mode' };
  }
  if (wordCount <= 4 && /\b(build\s*app\s*mode|app\s*mode)\b/i.test(lower)) {
    return { type: 'set_hero_mode', mode: 'build_app', label: 'Build App Mode' };
  }
  if (wordCount <= 4 && /\b(auto\s*doer\s*mode|doer\s*mode)\b/i.test(lower)) {
    return { type: 'set_hero_mode', mode: 'doer', label: 'Auto Doer Mode' };
  }

  return null;
}

/**
 * Splits chained multi-step voice utterances such as:
 * "dark mode on karo aur home screen kholo" or
 * "apps kholo phir ramesh ke naam 500 udhaar likho"
 * while preserving natural single-sentence search/compare queries intact.
 */
export function splitChainedProCommands(rawText: string): string[] {
  const cleaned = rawText.trim();
  if (!cleaned) return [];

  // Keep dual-subject 3x compare queries ("X search karo aur isse Y se 3x compare karo") intact
  if (/\b(isse|ise|isey|isko|is\s+ko)\b.*\b(3\s*x|three\s*x|compare|tulna)\b/i.test(cleaned)) {
    return [cleaned];
  }

  const parts = cleaned
    .split(/\s+(?:aur\s+phir|and\s+then|aur|phir|fir|then)\s+/i)
    .map((p) => p.trim())
    .filter((p) => p.length >= 2);

  if (parts.length <= 1) {
    return [cleaned];
  }

  // Only split when at least the first part resolves to a concrete action/navigation intent
  const firstIntent = resolveProIndiaVoiceIntent(parts[0]);
  if (!firstIntent || firstIntent.type === 'search_bar_query') {
    return [cleaned];
  }

  return parts.slice(0, 3);
}
