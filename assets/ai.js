/* ==========================================================================
   NEXAMED — NEXAMED AI
   The ask box at the top of /materials/assistant.

   A question goes to the site's Worker, which answers from the material the
   student is studying. A photo of a slide or a PDF can be sent instead.
   Nothing secret lives in this file: the Worker holds the account, this page
   only calls it.

   When the daily free allowance is spent, the assistant says so in one line
   and hands the question to the card search that already works, instead of
   failing.
   ========================================================================== */
(function () {
  'use strict';

  var API = 'https://nexamed-ai.nexamed.workers.dev';
  var CARD_INDEX = '/assets/materials/tropical-medicine/osce-day-1-index.json';
  var LECTURE_INDEX = '/assets/materials/search-index.json';
  var MAX_PDF = 8 * 1024 * 1024;
  var MAX_PHOTO = 12 * 1024 * 1024;
  var MAX_URI = 3400000;
  var MAX_PHOTO_SIDE = 1400;
  var HISTORY_TURNS = 6;

  var form = document.getElementById('aiForm');
  var input = document.getElementById('aiInput');
  var statusEl = document.getElementById('aiStatus');
  var threadEl = document.getElementById('aiThread');
  var photoInput = document.getElementById('aiPhoto');
  var pdfInput = document.getElementById('aiPdf');
  var goBtn = document.getElementById('aiGo');
  if (!form || !input) return;

  var cards = [];
  var pages = [];
  var history = [];
  var busy = false;

  /* ---------- small helpers ---------- */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function inline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  }

  function cells(line) {
    var t = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    return t.split('|').map(function (c) { return c.trim(); });
  }

  function table(head, rows) {
    var wrap = document.createElement('div');
    wrap.className = 'ai-table-wrap';
    var t = document.createElement('table');
    var thead = document.createElement('thead');
    var tr = document.createElement('tr');
    head.forEach(function (h) {
      var th = document.createElement('th');
      th.innerHTML = inline(h);
      tr.appendChild(th);
    });
    thead.appendChild(tr);
    t.appendChild(thead);
    var tb = document.createElement('tbody');
    rows.forEach(function (r) {
      var row = document.createElement('tr');
      for (var i = 0; i < head.length; i += 1) {
        var td = document.createElement('td');
        td.innerHTML = inline(r[i] || '');
        row.appendChild(td);
      }
      tb.appendChild(row);
    });
    t.appendChild(tb);
    wrap.appendChild(t);
    return wrap;
  }

  /* a small markdown renderer: headings, lists, tables, bold, code */
  function md(text) {
    var lines = String(text || '').split(/\r?\n/);
    var frag = document.createDocumentFragment();
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      if (/^\s*$/.test(line)) { i += 1; continue; }

      if (/\|/.test(line) && i + 1 < lines.length && /^\s*\|?[\s:\-|]+\|[\s:\-|]*$/.test(lines[i + 1])) {
        var head = cells(line);
        var rows = [];
        i += 2;
        while (i < lines.length && /\|/.test(lines[i]) && !/^\s*$/.test(lines[i])) {
          rows.push(cells(lines[i]));
          i += 1;
        }
        frag.appendChild(table(head, rows));
        continue;
      }

      if (/^\s*#{1,6}\s+/.test(line)) {
        var h = document.createElement('h4');
        h.innerHTML = inline(line.replace(/^\s*#{1,6}\s+/, ''));
        frag.appendChild(h);
        i += 1;
        continue;
      }

      if (/^\s*[-*]\s+/.test(line)) {
        var ul = document.createElement('ul');
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          var li = document.createElement('li');
          li.innerHTML = inline(lines[i].replace(/^\s*[-*]\s+/, ''));
          ul.appendChild(li);
          i += 1;
        }
        frag.appendChild(ul);
        continue;
      }

      if (/^\s*\d+[.)]\s+/.test(line)) {
        var ol = document.createElement('ol');
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
          var oli = document.createElement('li');
          oli.innerHTML = inline(lines[i].replace(/^\s*\d+[.)]\s+/, ''));
          ol.appendChild(oli);
          i += 1;
        }
        frag.appendChild(ol);
        continue;
      }

      var buf = [line];
      i += 1;
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^\s*[-*]\s+/.test(lines[i]) &&
             !/^\s*\d+[.)]\s+/.test(lines[i]) && !/^\s*#{1,6}\s+/.test(lines[i]) && !/\|/.test(lines[i])) {
        buf.push(lines[i]);
        i += 1;
      }
      var p = document.createElement('p');
      p.innerHTML = inline(buf.join(' '));
      frag.appendChild(p);
    }
    return frag;
  }

  function setStatus(text, resting) {
    statusEl.textContent = text || '';
    if (resting) statusEl.classList.add('ai-status--resting');
    else statusEl.classList.remove('ai-status--resting');
  }

  function lock(on) {
    busy = on;
    goBtn.disabled = on;
    photoInput.disabled = on;
    pdfInput.disabled = on;
  }

  function turn(question) {
    var box = document.createElement('div');
    box.className = 'ai-turn';
    var q = document.createElement('p');
    q.className = 'ai-q';
    q.textContent = question;
    box.appendChild(q);
    var a = document.createElement('div');
    a.className = 'ai-a';
    a.setAttribute('dir', 'auto');
    box.appendChild(a);
    threadEl.appendChild(box);
    box.scrollIntoView({ block: 'nearest' });
    return { box: box, answer: a };
  }

  function say(text) {
    var p = document.createElement('p');
    p.textContent = text;
    statusEl.textContent = '';
    statusEl.appendChild(p);
  }

  /* ---------- the material the answer is built from ---------- */

  /* AR-LEXICON START */

  /* Arabic letters are written several ways; the material is English, so every
     Arabic word the student types is folded to one spelling before it is looked
     up: diacritics and tatweel dropped, alef unified, ya/yaa and ta-marbuta
     folded to the forms Egyptians actually type. */
  function arNorm(w) {
    return String(w || '')
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/\u0624/g, '\u0648')
      .replace(/\u0626/g, '\u064A');
  }

  /* The everyday Arabic (Egyptian and formal) a student types, mapped onto the
     words the material is actually written in. Nothing here invents material:
     it only lets an Arabic question reach the English passage that answers it. */
  var AR_RAW = {
    /* the exam verbs and the question words */
    'الفرق': 'difference', 'فرق': 'difference', 'يفرق': 'difference', 'تفرق': 'difference', 'بيفرق': 'difference', 'بتفرق': 'difference',
    'قارن': 'compare', 'مقارنه': 'comparison', 'اشرح': 'explain', 'فسر': 'explain', 'وضح': 'explain', 'عرف': 'definition',
    'اذكر': 'list', 'عدد': 'list', 'انواع': 'types', 'نوع': 'type', 'وظيفه': 'function', 'وظيفته': 'function', 'فايده': 'importance', 'اهميه': 'importance',
    'اسباب': 'causes', 'سبب': 'cause', 'اعراض': 'symptoms', 'علامات': 'signs', 'علامه': 'sign', 'تشخيص': 'diagnosis',
    'علاج': 'treatment', 'مضاعفات': 'complications', 'وقايه': 'prevention', 'خطوات': 'steps', 'مراحل': 'stages',
    'مكونات': 'structure', 'تركيب': 'structure', 'تعريف': 'definition', 'معني': 'meaning', 'درجه': 'degree', 'معدل': 'rate',
    /* examination and the abdomen */
    'فحص': 'examination', 'جس': 'palpation', 'بتحس': 'palpation', 'تحس': 'palpation', 'لمس': 'palpation',
    'سماع': 'auscultation', 'دق': 'percussion', 'طرقعه': 'percussion', 'نظره': 'inspection', 'بالبصر': 'inspection',
    'بطن': 'abdomen abdominal', 'البطن': 'abdomen abdominal', 'صدر': 'chest thorax', 'حوض': 'pelvis', 'سره': 'umbilicus', 'السره': 'umbilicus',
    'نازله': 'shifted down', 'طالعه': 'everted', 'لبره': 'everted', 'غاطسه': 'inverted', 'غويطه': 'inverted',
    'انتفاخ': 'distension', 'منفوخ': 'distended', 'سوائل': 'fluid', 'مايه': 'fluid', 'مياه': 'fluid', 'سائل': 'fluid',
    'دالينس': 'dullness', 'تقليبيه': 'shifting', 'شيفتنج': 'shifting',
    /* organs and systems */
    'طحال': 'spleen splenic', 'الطحال': 'spleen splenic', 'كبد': 'liver hepatic', 'الكبد': 'liver hepatic',
    'كليه': 'kidney renal', 'الكليه': 'kidney renal', 'قلب': 'heart cardiac', 'القلب': 'heart cardiac',
    'رئه': 'lung pulmonary', 'الرئه': 'lung pulmonary', 'مخ': 'brain', 'المخ': 'brain', 'دماغ': 'brain',
    'عصب': 'nerve nervous', 'اعصاب': 'nerves nervous', 'شريان': 'artery arterial', 'وريد': 'vein venous',
    'معده': 'stomach gastric', 'امعاء': 'intestine', 'قولون': 'colon', 'مستقيم': 'rectum', 'مثانه': 'bladder',
    'رحم': 'uterus uterine', 'مبيض': 'ovary ovarian', 'خصيه': 'testis', 'مشيمه': 'placenta', 'جنين': 'embryo fetal',
    'حمل': 'pregnancy pregnant', 'ولاده': 'birth delivery', 'بويضه': 'ovum oocyte', 'حيوان منوي': 'sperm',
    'حبل شوكي': 'spinal cord', 'نخاع': 'marrow spinal', 'حنجره': 'larynx', 'قصبه': 'trachea bronchus',
    'جلد': 'skin cutaneous', 'الجلد': 'skin cutaneous', 'شعر': 'hair', 'اظافر': 'nails', 'عرق': 'sweat',
    'عين': 'eye ocular', 'ودن': 'ear', 'انف': 'nose', 'لسان': 'tongue', 'اسنان': 'teeth',
    /* tissues and cells */
    'خليه': 'cell cellular', 'الخليه': 'cell cellular', 'خلايا': 'cells cellular', 'نسيج': 'tissue', 'النسيج': 'tissue',
    'ظهاره': 'epithelium epithelial', 'طلائي': 'epithelial', 'ضام': 'connective', 'عضله': 'muscle muscular', 'عضلات': 'muscles muscle',
    'عضم': 'bone osseous', 'عظم': 'bone osseous', 'عظام': 'bones bone', 'مفصل': 'joint', 'مفاصل': 'joints',
    'غضروف': 'cartilage', 'رباط': 'ligament', 'وتر': 'tendon', 'لمفاوي': 'lymphatic lymph', 'لمفاويه': 'lymphatic',
    'نواه': 'nucleus nuclear', 'النواه': 'nucleus nuclear', 'سيتوبلازم': 'cytoplasm', 'غشاء': 'membrane',
    'ميتوكوندريا': 'mitochondria', 'رايبوسوم': 'ribosome', 'ليسوسوم': 'lysosome', 'جولجي': 'golgi',
    'انوبلازميه': 'endoplasmic', 'هيكل': 'cytoskeleton', 'كروموسوم': 'chromosome', 'جين': 'gene genetic', 'جينات': 'genes',
    'انقسام': 'division', 'ميتوز': 'mitosis', 'ميوز': 'meiosis', 'تضاعف': 'replication', 'نسخ': 'transcription',
    'ترجمه': 'translation', 'طفره': 'mutation', 'تمايز': 'differentiation', 'تكاثر': 'proliferation',
    'دوره': 'cycle', 'الخلويه': 'cell', 'حويصله': 'vesicle', 'نقل': 'transport', 'انتشار': 'diffusion',
    'اسموزيه': 'osmosis osmotic', 'ضغط': 'pressure', 'توازن': 'homeostasis balance', 'جهد': 'potential',
    /* chemistry */
    'هرمون': 'hormone', 'هرمونات': 'hormones', 'انزيم': 'enzyme', 'انزيمات': 'enzymes', 'خميره': 'enzyme',
    'بروتين': 'protein', 'بروتينات': 'proteins', 'دهون': 'lipid fat', 'دهن': 'lipid fat', 'كوليسترول': 'cholesterol',
    'سكر': 'carbohydrate glucose sugar', 'سكريات': 'carbohydrates sugars', 'نشويات': 'starch', 'جلوكوز': 'glucose',
    'حمض': 'acid', 'حامض': 'acid', 'قلوي': 'alkali base', 'تفاعل': 'reaction', 'تفاعلات': 'reactions',
    'تكسير': 'breakdown', 'بناء': 'synthesis', 'تخزين': 'storage', 'طاقه': 'energy', 'ايض': 'metabolism',
    'تمثيل': 'metabolism', 'تنفس': 'respiration', 'هضم': 'digestion', 'امتصاص': 'absorption', 'افراز': 'secretion',
    'املاح': 'salts', 'ملح': 'salt', 'ماء': 'water', 'احماض': 'acids', 'اماعيه': 'amino', 'نيوكليك': 'nucleic',
    ' dna': 'dna', 'rna': 'rna', 'فيتامين': 'vitamin', 'فيتامينات': 'vitamins', 'حديد': 'iron', 'كالسيوم': 'calcium',
    'صوديوم': 'sodium', 'بوتاسيوم': 'potassium', 'اكسجين': 'oxygen', 'ثاني اكسيد الكربون': 'carbon dioxide',
    /* disease words */
    'التهاب': 'inflammation inflammatory', 'ورم': 'tumour tumor', 'سرطان': 'cancer malignant', 'تليف': 'fibrosis',
    'عدوي': 'infection', 'بكتيريا': 'bacteria bacterial', 'فيروس': 'virus viral', 'طفيل': 'parasite parasitic',
    'فطريات': 'fungi fungal', 'حمي': 'fever', 'صفار': 'jaundice', 'انيميا': 'anaemia anemia', 'نزيف': 'bleeding haemorrhage',
    'جلطه': 'thrombosis clot', 'سكته': 'stroke', 'فشل': 'failure', 'تسمم': 'toxicity poisoning', 'دوخه': 'dizziness',
    'الم': 'pain', 'وجع': 'pain', 'تعب': 'fatigue', 'ترجيع': 'vomiting', 'اسهال': 'diarrhoea diarrhea', 'امساك': 'constipation',
    'كحه': 'cough', 'ضيق نفس': 'dyspnoea breathlessness', 'دوالي': 'varices', 'قرحه': 'ulcer', 'خراج': 'abscess',
    'استسقاء': 'ascites', 'الاستسقاء': 'ascites', 'سمنه': 'obesity obese', 'السمنه': 'obesity obese', 'نحافه': 'thin weight loss',
    'سكر': 'diabetes glucose', 'ضغط الدم': 'blood pressure', 'مناعه': 'immunity immune', 'حساسيه': 'allergy allergic',
    /* blood */
    'دم': 'blood', 'الدم': 'blood', 'بلازما': 'plasma', 'صفائح': 'platelets', 'تخثر': 'coagulation clotting',
    'هيموجلوبين': 'haemoglobin hemoglobin', 'كريات': 'blood cells corpuscles', 'فصيله': 'group', 'فصائل': 'groups',
    /* care */
    'دواء': 'drug treatment', 'ادويه': 'drugs', 'جراحه': 'surgery surgical', 'عمليه': 'operation', 'اشعه': 'radiology x-ray',
    'تحليل': 'analysis test', 'عینه': 'sample', 'تطعيم': 'vaccine vaccination', 'مضاد حيوي': 'antibiotic',
    /* anatomy regions */
    'راس': 'head', 'رقبه': 'neck', 'ظهر': 'back', 'صدر': 'chest', 'اطراف': 'limbs', 'ايد': 'hand upper limb',
    'رجل': 'leg lower limb', 'قدم': 'foot', 'كتف': 'shoulder', 'كوع': 'elbow', 'رسغ': 'wrist', 'ركبه': 'knee',
    'ورك': 'hip', 'فخذ': 'thigh femur', 'ساق': 'leg tibia', 'ضلع': 'rib', 'ضلوع': 'ribs', 'فقرات': 'vertebrae vertebral',
    'عمود فقري': 'vertebral column', 'جمجمه': 'skull', 'حوض': 'pelvis pelvic', 'حجاب حاجز': 'diaphragm',
    /* muscle and movement */
    'انقباض': 'contraction', 'ارتخاء': 'relaxation', 'حركه': 'movement', 'توتر': 'tone tension', 'شد': 'tension',
    /* nerve */
    'سمبثاوي': 'sympathetic', 'باراسمبثاوي': 'parasympathetic', 'مستقبل': 'receptor', 'مستقبلات': 'receptors',
    'ناقل': 'transmitter', 'اشاره': 'signal signalling', 'سيال': 'impulse', 'راحه': 'resting'
  };

  var AR_LEX = {};
  for (var arKey in AR_RAW) {
    if (Object.prototype.hasOwnProperty.call(AR_RAW, arKey)) AR_LEX[arNorm(arKey).replace(/\s+/g, ' ')] = AR_RAW[arKey];
  }

  var AR_STOP = {};
  ('في من عن علي على اللي ال هو هي هم ان انه انها اني انا احنا مع بعد قبل كل بس ده دي دا كده كدا ممكن عايز عاوز عايزه قولي قوللي احكي حكايه يا و او ثم لكن كذلك برضه برضو حتي جدا اوي اوي قوي زي ازاي ازاى ليه ليش امتي فين مين كام ايه ايه؟ يعني يعنى ممكن اشرحلي اشرح لي بين ازاى').split(' ')
    .forEach(function (w) { AR_STOP[arNorm(w)] = 1; });

  /* phrases: they carry the intent, so they add their terms as well */
  var AR_PHRASES = [
    ['الفرق بين', 'difference'], ['افرق بين', 'difference'], ['بتفرق بين', 'difference'], ['بين', ''],
    ['يعني ايه', ''], ['يعني اي', ''], ['ايه معني', 'meaning'], ['ايه هي', ''], ['ايه هو', ''],
    ['بتحسها ازاي', 'palpation how'], ['بتحسه ازاي', 'palpation how'], ['بتتشخص ازاي', 'diagnosis'],
    ['اسبابها ايه', 'causes'], ['علاجها ايه', 'treatment'], ['بيحصل ليه', 'why causes'], ['بتحصل ليه', 'why causes'],
    ['بتتكون ازاي', 'formation'], ['بيتكون ازاي', 'formation'], ['بتشتغل ازاي', 'mechanism function']
  ];
  var AR_PHRASES_N = AR_PHRASES.map(function (p) { return [arNorm(p[0]), p[1]]; });

  /* One query, turned into the English words the material uses. Latin words the
     student typed are kept as they are, so a mixed question works too. */
  function terms(q) {
    var s = String(q || '').toLowerCase();
    var out = [];
    var latin = s.match(/[a-z][a-z0-9-]{2,}/g) || [];
    for (var i = 0; i < latin.length; i += 1) out.push(latin[i]);

    var arWords = s.match(/[\u0600-\u06FF]+/g) || [];
    var arJoined = arNorm(arWords.join(' '));
    for (var j = 0; j < arWords.length; j += 1) {
      var n = arNorm(arWords[j]);
      if (!n || AR_STOP[n]) continue;
      var hit = AR_LEX[n];
      if (!hit && n.length > 3 && n.slice(0, 2) === '\u0627\u0644') hit = AR_LEX[n.slice(2)];
      if (!hit) {
        var cut = n.replace(/^[\u0648\u0628\u0644\u0643\u0641]/, '');
        hit = AR_LEX[cut] || (cut.length > 3 && cut.slice(0, 2) === '\u0627\u0644' ? AR_LEX[cut.slice(2)] : '');
      }
      if (hit) {
        var parts = hit.split(' ');
        for (var k = 0; k < parts.length; k += 1) if (parts[k]) out.push(parts[k]);
      }
    }

    for (var p = 0; p < AR_PHRASES_N.length; p += 1) {
      if (arJoined.indexOf(AR_PHRASES_N[p][0]) !== -1) {
        var t = AR_PHRASES_N[p][1].split(' ');
        for (var m = 0; m < t.length; m += 1) if (t[m]) out.push(t[m]);
      }
    }

    var seen = {}, res = [];
    for (var z = 0; z < out.length; z += 1) {
      if (out[z] && !seen[out[z]]) { seen[out[z]] = 1; res.push(out[z]); }
    }
    return res;
  }

  /* Rare words carry the question; common ones (types, function) carry almost
     nothing. Weights are learned once from the material itself. */
  var IDF = null;
  var UNITS = null;

  function units() {
    if (UNITS) return UNITS;
    var list = [];
    for (var c = 0; c < cards.length; c += 1) {
      var card = cards[c];
      list.push({ kind: 'card', ref: card, title: String(card.q || ''), body: String(card.q || '') + ' ' + (card.a || []).join(' ') });
    }
    for (var d = 0; d < pages.length; d += 1) {
      var doc = pages[d];
      list.push({ kind: 'doc', ref: doc, title: String(doc.t || '') + ' ' + String(doc.s || ''), body: (doc.p || []).join(' ') });
    }
    for (var u = 0; u < list.length; u += 1) {
      list[u].low = (list[u].title + ' ' + list[u].body).toLowerCase();
      list[u].titleLow = list[u].title.toLowerCase();
      list[u].bodyLow = list[u].body.toLowerCase();
    }
    UNITS = list;
    return UNITS;
  }

  function buildIdf(ts) {
    var list = units();
    var idf = {};
    for (var i = 0; i < ts.length; i += 1) {
      var t = ts[i], n = 0;
      for (var u = 0; u < list.length; u += 1) if (list[u].low.indexOf(t) !== -1) n += 1;
      idf[t] = Math.log(1 + list.length / (1 + n));
    }
    return idf;
  }

  function scoreUnit(u, ts, idf) {
    var total = 0;
    for (var i = 0; i < ts.length; i += 1) {
      var t = ts[i];
      var inTitle = u.titleLow.indexOf(t) !== -1;
      var inBody = u.bodyLow.indexOf(t) !== -1;
      if (!inBody && !inTitle) continue;
      var w = idf[t] || 1;
      total += w * ((inTitle ? 3 : 0) + (inBody ? 1 : 0));
    }
    return total;
  }

  function bestPage(doc, ts, idf) {
    var best = null, bestScore = -1;
    for (var p = 0; p < (doc.p || []).length; p += 1) {
      var text = String(doc.p[p] || '');
      var low = text.toLowerCase();
      var sc = 0, distinct = 0;
      for (var i = 0; i < ts.length; i += 1) {
        if (low.indexOf(ts[i]) !== -1) { sc += (idf[ts[i]] || 1); distinct += 1; }
      }
      if (p === 0 && (doc.p || []).length > 2) sc *= 0.6;
      if (distinct > 0 && sc > bestScore) { bestScore = sc; best = text; }
    }
    return best;
  }

  function contextFor(q) {
    var ts = terms(q);
    if (!ts.length) return [];
    var list = units();
    var idf = buildIdf(ts);

    var cardHits = [], docHits = [];
    for (var i = 0; i < list.length; i += 1) {
      var u = list[i];
      var sc = scoreUnit(u, ts, idf);
      if (sc <= 0) continue;
      (u.kind === 'card' ? cardHits : docHits).push({ sc: sc, u: u });
    }
    cardHits.sort(function (a, b) { return b.sc - a.sc; });
    docHits.sort(function (a, b) { return b.sc - a.sc; });

    var best = Math.max(cardHits.length ? cardHits[0].sc : 0, docHits.length ? docHits[0].sc : 0);
    if (best <= 0) return [];
    var floor = best * 0.5;

    var out = [];
    for (var c = 0; c < cardHits.length && out.length < 3; c += 1) {
      if (cardHits[c].sc < floor) break;
      var card = cardHits[c].u.ref;
      out.push({ q: card.q, a: card.a });
    }
    var picked = 0;
    for (var d = 0; d < docHits.length && picked < 2; d += 1) {
      if (docHits[d].sc < floor) break;
      var doc = docHits[d].u.ref;
      var page = bestPage(doc, ts, idf);
      if (!page) continue;
      out.push({ q: (doc.s || '') + ': ' + (doc.t || ''), a: [excerpt(page, ts, idf)] });
      picked += 1;
    }
    return out;
  }

  function excerpt(text, ts, idf) {
    var low = String(text).toLowerCase();
    var at = -1, bestW = -1;
    for (var i = 0; i < ts.length; i += 1) {
      var found = low.indexOf(ts[i]);
      if (found === -1) continue;
      var w = (idf && idf[ts[i]]) || 1;
      if (w > bestW) { bestW = w; at = found; }
    }
    if (at === -1) at = 0;
    var from = Math.max(at - 250, 350);
    return String(text).slice(from, from + 1700);
  }

  /* AR-LEXICON END */

  /* ---------- talking to the Worker ---------- */

  function ask(text) {
    var q = String(text || '').trim();
    if (!q) { setStatus('Type a question first.'); input.focus(); return; }
    if (busy) return;
    lock(true);
    var t0 = Date.now();
    setStatus('Thinking\u2026 0s');
    var ticker = setInterval(function () {
      setStatus('Thinking\u2026 ' + Math.round((Date.now() - t0) / 1000) + 's');
    }, 1000);

    var messages = history.slice(-HISTORY_TURNS).concat([{ role: 'user', content: q }]);
    var box = turn(q);
    box.answer.textContent = '\u2026';

    fetch(API + '/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: messages, cards: contextFor(q) })
    }).then(function (r) { return r.json(); }).then(function (o) {
      clearInterval(ticker);
      lock(false);
      if (o && o.ok && o.answer) {
        box.answer.textContent = '';
        box.answer.appendChild(md(o.answer));
        history = messages.concat([{ role: 'assistant', content: o.answer }]);
        noteAllowance(o);
      } else {
        box.box.parentNode.removeChild(box.box);
        handle(o || {}, q);
      }
    }).catch(function () {
      clearInterval(ticker);
      lock(false);
      box.box.parentNode.removeChild(box.box);
      setStatus('The connection dropped before the answer came back. Try again.');
    });
  }

  function handle(o, q) {
    var reason = o.reason || '';
    if (reason === 'resting') { degrade(q); return; }
    if (reason === 'slow') {
      setStatus('That is a lot of questions from this connection at once. Try again in ' + (o.retryMinutes || 10) + ' minutes, or use the card search below.');
      return;
    }
    if (reason === 'busy') { setStatus('The model is busy right now. Try again in a moment.'); return; }
    if (reason === 'pdf-too-big') {
      setStatus('That PDF is ' + mb(o.bytes) + '. The limit is 8 MB, so send a smaller file or a photo of the pages you need.');
      return;
    }
    if (reason === 'image-too-big') {
      setStatus('That photo is still too large after resizing. Try a smaller one, or send the slide as a PDF.');
      return;
    }
    if (reason === 'unsupported-image') {
      setStatus('That image type (' + (o.found || 'unknown') + ') is not supported. Send a JPEG, PNG or WebP photo.');
      return;
    }
    if (reason === 'unsupported') {
      setStatus('That file is not a photo or a PDF. Send a JPEG, PNG or WebP photo, or a PDF.');
      return;
    }
    if (reason === 'pdf-unreadable') {
      setStatus('That PDF has no text the reader can extract. It is probably a scan of images or a locked file, so send photos of the pages instead.');
      return;
    }
    setStatus('The assistant could not answer that one. Try again, or use the card search below.');
  }

  /* the allowance, said once and quietly, and only when it is nearly gone */
  function noteAllowance(o) {
    var cap = o && o.cap, today = o && o.today;
    if (!cap || !today) { setStatus(''); return; }
    var left = cap - today;
    if (left <= Math.max(3, Math.round(cap * 0.1))) {
      setStatus('The assistant is close to its daily limit and may rest until it resets.');
    } else {
      setStatus('');
    }
  }

  /* the allowance is spent: hand the question to the search that always works */
  function degrade(q) {
    setStatus('The assistant is resting until it resets. The card search below still has your question.', true);
    var searchInput = document.getElementById('asInput');
    if (searchInput) {
      searchInput.value = q || '';
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      var panel = document.querySelector('.as-panel');
      if (panel && panel.scrollIntoView) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* ---------- a photo or a PDF ---------- */

  function mb(bytes) { return (Math.round(bytes / 104857.6) / 10) + ' MB'; }

  function sendImage(file) {
    if (!/^image\//.test(file.type)) {
      setStatus('That is not an image (' + (file.type || 'unknown type') + '). Send a JPEG, PNG or WebP photo, or a PDF.');
      return;
    }
    if (file.size > MAX_PHOTO) {
      setStatus('That photo is ' + mb(file.size) + '. The limit is 12 MB, so take a smaller photo.');
      return;
    }
    setStatus('Reading the photo\u2026');
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var w = img.width, h = img.height;
      if (w > h && w > MAX_PHOTO_SIDE) { h = Math.round(h * MAX_PHOTO_SIDE / w); w = MAX_PHOTO_SIDE; }
      else if (h >= w && h > MAX_PHOTO_SIDE) { w = Math.round(w * MAX_PHOTO_SIDE / h); h = MAX_PHOTO_SIDE; }
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      var uri;
      try { uri = canvas.toDataURL('image/jpeg', 0.82); } catch (e) { uri = ''; }
      if (!uri || uri.length > MAX_URI) {
        setStatus('That photo is too large to send even after resizing. Try a smaller one.');
        return;
      }
      sendDoc(JSON.stringify({ dataUri: uri, name: file.name }), 'application/json', 'the photo');
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      setStatus('This browser cannot open that image format (iPhone HEIC photos often fail). Take the photo with the camera button, or send a PDF.');
    };
    img.src = url;
  }

  function sendPdf(file) {
    if (file.type && file.type !== 'application/pdf') {
      setStatus('That is not a PDF (' + file.type + '). Send a PDF, or a photo of the pages.');
      return;
    }
    if (file.size > MAX_PDF) {
      setStatus('That PDF is ' + mb(file.size) + '. The limit is 8 MB, so send a smaller file or a photo of the pages you need.');
      return;
    }
    setStatus('Reading the PDF\u2026');
    sendDoc(file, 'application/pdf', 'the PDF');
  }

  function sendDoc(body, type, label) {
    if (busy) return;
    lock(true);
    var t0 = Date.now();
    setStatus('Reading ' + label + '\u2026 0s');
    var ticker = setInterval(function () {
      setStatus('Reading ' + label + '\u2026 ' + Math.round((Date.now() - t0) / 1000) + 's');
    }, 1000);
    var box = turn(label.charAt(0).toUpperCase() + label.slice(1) + ': what is in it?');
    box.answer.textContent = '\u2026';

    fetch(API + '/doc', { method: 'POST', headers: { 'content-type': type }, body: body })
      .then(function (r) { return r.json(); }).then(function (o) {
        clearInterval(ticker);
        lock(false);
        if (o && o.ok && o.answer) {
          box.answer.textContent = '';
          box.answer.appendChild(md(o.answer));
          if (o.truncated) {
            var note = document.createElement('p');
            note.className = 'ai-cost';
            note.textContent = 'This file is long, so this covers the first part of it.';
            box.box.appendChild(note);
          }
          noteAllowance(o);
        } else {
          box.box.parentNode.removeChild(box.box);
          handle(o || {}, '');
        }
      }).catch(function () {
        clearInterval(ticker);
        lock(false);
        box.box.parentNode.removeChild(box.box);
        setStatus('The connection dropped before the answer came back. Try again.');
      });
  }

  /* ---------- wiring ---------- */

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    ask(input.value);
    input.value = '';
    input.focus();
  });

  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      ask(input.value);
      input.value = '';
    }
  });

  photoInput.addEventListener('change', function () {
    var f = photoInput.files && photoInput.files[0];
    photoInput.value = '';
    if (f) sendImage(f);
  });

  pdfInput.addEventListener('change', function () {
    var f = pdfInput.files && pdfInput.files[0];
    pdfInput.value = '';
    if (f) sendPdf(f);
  });

  /* land on the page ready to type: the button on a lecture page hands over ?q= */
  var params = new URLSearchParams(location.search);
  var prefill = params.get('q') || params.get('ask') || '';
  if (prefill) input.value = prefill;
  setTimeout(function () {
    try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
  }, 60);

  /* the material, for grounding the answer */
  fetch(CARD_INDEX, { credentials: 'same-origin' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) { if (data && data.cards) cards = data.cards; })
    .catch(function () { /* the lecture index alone still grounds an answer */ })
    .then(function () {
      return fetch(LECTURE_INDEX, { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) { if (data && data.docs) pages = data.docs; })
        .catch(function () {});
    })
    .then(function () {
      if (!statusEl.textContent) {
        setStatus('Ask anything from the material, or send a photo of a slide or a PDF.');
      }
    });
})();
