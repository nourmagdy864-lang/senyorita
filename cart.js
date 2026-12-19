/* ============================================================
   مطعم سينيوريتا — order flow (cart → WhatsApp)
   local only: no backend, no accounts, no payment
   ============================================================ */
(function () {
  'use strict';

  var WA = '201124767732';
  var STORE = 'senyorita-cart-v2';
  var FORM = 'senyorita-cart-form-v1';
  var SIZES = ['صغير', 'وسط', 'لارج'];

  /* --- which WhatsApp opens ------------------------------------------
     Android picks the app that answers a wa.me link from the phone's own
     "open by default" setting, so a customer who also has WhatsApp
     Business can land in Business. An Android intent that names the
     consumer package (com.whatsapp) asks for that app directly, and
     falls back to the plain wa.me link when it is not installed.
     iOS and desktop keep wa.me, which always resolves to the app. */
  var IS_ANDROID = /Android/i.test(navigator.userAgent || '');

  function waHref(text) {
    var web = 'https://wa.me/' + WA + (text ? '?text=' + encodeURIComponent(text) : '');
    if (!IS_ANDROID) return web;
    var q = 'phone=' + WA + (text ? '&text=' + encodeURIComponent(text) : '');
    return 'intent://send?' + q + '#Intent;scheme=whatsapp;package=com.whatsapp;' +
      'S.browser_fallback_url=' + encodeURIComponent(web) + ';end';
  }

  function openWA(text) {
    var a = document.createElement('a');
    a.href = waHref(text);
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
  }

  function copyText(t) {
    var legacy = function () {
      try {
        var ta = document.createElement('textarea');
        ta.value = t;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch (e) { return false; }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(t).then(function () { return true; }, legacy);
    }
    return Promise.resolve(legacy());
  }

  var items = [];   /* [{key,name,size,price,qty}] */
  var rows = [];    /* pizza rows: [{name,prices,el}] */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function money(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function total() {
    return items.reduce(function (s, it) { return s + it.price * it.qty; }, 0);
  }
  function count() {
    return items.reduce(function (s, it) { return s + it.qty; }, 0);
  }
  function countLabel(n) {
    if (n === 1) return 'صنف واحد';
    if (n === 2) return 'صنفين';
    if (n >= 3 && n <= 10) return n + ' أصناف';
    return n + ' صنف';
  }
  function brand() {
    var w = $('.wm .w2');
    return w ? w.textContent.trim() : 'سينيوريتا';
  }

  /* ---------- storage ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(STORE);
      if (raw) {
        var a = JSON.parse(raw);
        if (Array.isArray(a)) {
          items = a.filter(function (x) { return x && x.key && x.name && x.price >= 0 && x.qty > 0; });
        }
      }
    } catch (e) { items = []; }
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(items)); } catch (e) {}
  }
  function loadForm() {
    try { var raw = localStorage.getItem(FORM); return raw ? JSON.parse(raw) : {}; }
    catch (e) { return {}; }
  }
  function saveForm(o) {
    try { localStorage.setItem(FORM, JSON.stringify(o)); } catch (e) {}
  }

  /* ---------- build size controls ---------- */
  function buildRows() {
    rows = [];
    $$('.it').forEach(function (el, i) {
      var nm = $('.nm', el), box = $('.sz', el);
      if (!nm || !box) return;
      var prices = (el.getAttribute('data-p') || '').split(',').map(function (v) {
        return parseInt(v.replace(/[^\d]/g, ''), 10) || 0;
      });
      var name = (nm.childNodes[0] && nm.childNodes[0].textContent || nm.textContent).trim();
      rows.push({ name: name, prices: prices, el: el });

      box.innerHTML = prices.map(function (p, k) {
        return '<button type="button" class="szb" data-i="' + i + '" data-k="' + k + '"' +
          ' aria-label="أضف ' + name + ' ' + SIZES[k] + ' بـ ' + p + ' جنيه">' +
          '<span class="v">' + p + '</span><span class="q">0</span></button>';
      }).join('');
    });
  }

  function find(key) {
    for (var k = 0; k < items.length; k++) if (items[k].key === key) return items[k];
    return null;
  }

  function add(key, name, size, price, n) {
    var it = find(key);
    if (it) it.qty = Math.min(99, it.qty + (n || 1));
    else items.push({ key: key, name: name, size: size || '', price: price, qty: n || 1 });
    save(); paint();
  }
  function dec(key) {
    var it = find(key);
    if (!it) return;
    it.qty -= 1;
    if (it.qty <= 0) items = items.filter(function (x) { return x.key !== key; });
    save(); paint();
  }
  function removeAt(key) {
    items = items.filter(function (x) { return x.key !== key; });
    save(); paint();
  }

  /* ---------- header + dock ---------- */
  var cartBtn, cartNum, dock, dockLabel;

  function paintHeader() {
    var n = count();
    if (cartNum) cartNum.textContent = n > 9 ? '9+' : String(n);
    if (cartBtn) {
      cartBtn.classList.toggle('has', n > 0);
      cartBtn.classList.remove('pop');
      void cartBtn.offsetWidth;
      cartBtn.classList.add('pop');
    }
  }

  function paintDock() {
    if (!dock || !dockLabel) return;
    var n = count();
    if (n > 0) {
      dock.classList.add('cart');
      dockLabel.innerHTML = 'السلة · <span class="dc">' + countLabel(items.length) +
        '</span> · ' + money(total()) + ' <i>ج</i>';
    } else {
      dock.classList.remove('cart');
      dockLabel.innerHTML = 'اطلب على واتساب';
    }
  }

  /* ---------- row state ---------- */
  function paintRows() {
    $$('.szb').forEach(function (b) {
      var key = b.getAttribute('data-i') + '-' + b.getAttribute('data-k');
      var it = find(key);
      b.classList.toggle('on', !!it);
      var q = $('.q', b);
      if (q) q.textContent = it ? it.qty : '0';
    });
    $$('.oadd').forEach(function (b, i) {
      var it = find('o' + i);
      b.classList.toggle('on', !!it);
      b.textContent = it ? String(it.qty) : '+';
    });
  }

  /* ---------- sheet ---------- */
  var wrap, linesEl, totEl, ccount, form, hint;

  function lineHTML(it, k) {
    return '<div class="cline" data-k="' + it.key + '" style="animation-delay:' + (k * 30) + 'ms">' +
      '<p class="cn">' + it.name + (it.size ? ' <span class="csz">· ' + it.size + '</span>' : '') + '</p>' +
      '<span class="cl">' + money(it.price * it.qty) + ' <i>ج</i></span>' +
      '<p class="cu">' + money(it.price) + ' ج للصنف' +
        ' · <button class="cx" type="button" data-k="' + it.key + '">حذف</button></p>' +
      '<span class="cq">' +
        '<button class="minus" type="button" data-k="' + it.key + '" aria-label="قلل">−</button>' +
        '<span class="n">' + it.qty + '</span>' +
        '<button class="plus" type="button" data-k="' + it.key + '" aria-label="زوّد">+</button>' +
      '</span>' +
    '</div>';
  }

  function paintSheet() {
    if (!linesEl) return;
    var n = count();
    if (ccount) ccount.textContent = n ? countLabel(items.length) : 'فاضية';
    if (!items.length) {
      linesEl.innerHTML = '<div class="cempty"><b>السلة فاضية</b>' +
        'اختار البيتزا وحجمها من المنيو، أو عرض من عروض الكريسماس، وهتلاقيها هنا.</div>';
      if (totEl) totEl.style.display = 'none';
      if (form) form.style.display = 'none';
    } else {
      linesEl.innerHTML = items.map(lineHTML).join('');
      if (totEl) {
        totEl.style.display = '';
        $('.ctot b', totEl.parentNode).innerHTML = money(total()) + ' <i>ج</i>';
      }
      if (form) form.style.display = '';
    }
    paintDock();
  }

  function paint() {
    paintHeader(); paintRows(); paintSheet();
  }

  function open() {
    if (!wrap) return;
    wrap.classList.add('open');
    wrap.removeAttribute('hidden');
    wrap.removeAttribute('aria-hidden');
    document.documentElement.style.overflow = 'hidden';
    paintSheet();
  }
  function close() {
    if (!wrap) return;
    wrap.classList.remove('open');
    document.documentElement.style.overflow = '';
    setTimeout(function () {
      if (!wrap.classList.contains('open')) { wrap.setAttribute('hidden', ''); wrap.setAttribute('aria-hidden', 'true'); }
    }, 380);
  }

  /* ---------- form + WhatsApp ---------- */
  function fld(k) { return form ? form.elements[k] : null; }

  function normPhone(v) {
    var d = String(v || '').replace(/\D/g, '');
    if (d.length > 11 && d.slice(0, 2) === '20') d = '0' + d.slice(2);
    return d.slice(0, 11);
  }

  function readForm() {
    var o = { name: '', phone: '', addr: '', note: '' };
    if (!form) return o;
    o.name = (fld('name').value || '').trim();
    o.phone = normPhone(fld('phone').value);
    o.addr = (fld('addr').value || '').trim();
    o.note = (fld('note').value || '').trim();
    return o;
  }

  function mark(input, ok) {
    if (!input) return;
    input.classList.toggle('err', !ok);
    var f = input.closest('.fld');
    if (f) f.classList.toggle('bad', !ok);
  }

  function validate(o) {
    var bad = [];
    var nameOk = o.name.length >= 2;
    var phoneOk = /^01\d{9}$/.test(o.phone);
    var addrOk = o.addr.length >= 3;
    mark(fld('name'), nameOk);
    mark(fld('phone'), phoneOk);
    mark(fld('addr'), addrOk);
    if (!nameOk) bad.push(fld('name'));
    if (!phoneOk) bad.push(fld('phone'));
    if (!addrOk) bad.push(fld('addr'));
    return bad;
  }

  function message(o) {
    /* Read by a shop on WhatsApp: bold header, one block for the customer,
       one line per item with the price on the same edge of every line, and
       the total on its own. No "qty x price" anywhere: a multiplication
       sign between two numbers reverses in an RTL paragraph and reads as
       nonsense, so quantity rides as a word ("عدد 2") and the line shows
       what it costs. */
    var L = [];
    L.push('*طلب جديد — سينيوريتا*');
    L.push('الاسم: ' + o.name);
    L.push('الموبايل: ' + o.phone);
    L.push('العنوان: ' + o.addr);
    if (o.note) L.push('ملاحظات: ' + o.note);
    L.push('');
    L.push('*الطلب*');
    items.forEach(function (it) {
      /* Every line opens with the count so the column reads straight down.
         "عدد" before the digit and the item name after it means the number
         is flanked by Arabic on both sides and cannot reverse. When there
         is more than one, the unit price follows in brackets so the shop
         can check the arithmetic. */
      var line = 'عدد ' + it.qty + ' — ' + it.name;
      if (it.size) line += ' (' + it.size + ')';
      line += ' — ' + money(it.price * it.qty) + ' ج';
      if (it.qty > 1) line += ' (' + money(it.price) + ' للواحدة)';
      L.push(line);
    });
    L.push('');
    L.push('*الإجمالي: ' + money(total()) + ' ج*');
    L.push('');
    L.push('بنأكد الميعاد والتفاصيل هنا على واتساب.');
    return L.join('\n');
  }

  function submit(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (!items.length) return;
    var o = readForm();
    var bad = validate(o);
    if (bad.length) {
      if (hint) hint.classList.add('on');
      if (bad[0]) bad[0].focus({ preventScroll: false });
      return;
    }
    if (hint) hint.classList.remove('on');
    fld('phone').value = o.phone;
    saveForm(o);
    openWA(message(o));
  }

  /* ---------- wire ---------- */
  function wire() {
    cartBtn = document.getElementById('cartBtn');
    cartNum = document.getElementById('cartNum');
    dock = $('.dock');
    var dockA = dock && $('.btn', dock);
    if (dockA) {
      dockA.innerHTML = '<span class="dlab">اطلب على واتساب</span>';
      dockLabel = $('.dlab', dockA);
      dockA.addEventListener('click', function (ev) {
        if (count() > 0) { ev.preventDefault(); open(); }
      });
    }
    if (cartBtn) cartBtn.addEventListener('click', open);

    wrap = $('.cwrap');
    if (wrap) {
      linesEl = $('.clines', wrap);
      totEl = $('.ctot', wrap);
      ccount = $('.ccount', wrap);
      form = $('.cform', wrap);
      hint = $('.chint', wrap);

      $('.cback', wrap).addEventListener('click', close);
      $('.cclose', wrap).addEventListener('click', close);
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && wrap.classList.contains('open')) close();
      });

      linesEl.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) return;
        var key = b.getAttribute('data-k');
        if (b.classList.contains('cx')) removeAt(key);
        else if (b.classList.contains('plus')) add(key, find(key) ? find(key).name : '', find(key) ? find(key).size : '', find(key) ? find(key).price : 0, 1);
        else if (b.classList.contains('minus')) dec(key);
      });

      form.addEventListener('submit', submit);

      var draft = loadForm();
      ['name', 'phone', 'addr', 'note'].forEach(function (k) {
        var el = fld(k);
        if (draft[k]) el.value = draft[k];
        el.addEventListener('input', function () {
          if (k === 'phone') {
            var d = normPhone(el.value);
            if (d !== el.value) el.value = d;
          }
          mark(el, true);
          saveForm(readForm());
        });
      });

      var sub = $('.csubmit', wrap);
      if (sub) sub.addEventListener('click', function () { submit(); });

      var copyBtn = $('.ccopy', wrap);
      var toast = $('.ctoast', wrap);
      var toastT;
      function flash(msg) {
        if (!toast) return;
        toast.textContent = msg;
        toast.classList.add('on');
        clearTimeout(toastT);
        toastT = setTimeout(function () { toast.classList.remove('on'); }, 4000);
      }
      if (copyBtn) copyBtn.addEventListener('click', function () {
        if (!items.length) return;
        var o = readForm();
        var bad = validate(o);
        if (bad.length) {
          if (hint) hint.classList.add('on');
          if (bad[0]) bad[0].focus({ preventScroll: false });
        }
        copyText(message(o)).then(function (ok) {
          flash(ok ? 'الطلب اتنسخ ✓ ابعته على 0112 476 7732' : 'مقدرناش ننسخ تلقائيًا — علّم على النص وانسخه');
        });
      });
    }

    document.addEventListener('click', function (e) {
      var b = e.target.closest('.szb');
      if (b) {
        var i = +b.getAttribute('data-i'), k = +b.getAttribute('data-k');
        var r = rows[i];
        if (!r) return;
        add(i + '-' + k, r.name, SIZES[k], r.prices[k], 1);
        return;
      }
      var o = e.target.closest('.oadd');
      if (o) {
        var host = o.closest('[data-name]') || o;
        var nm = host.getAttribute('data-name');
        var pr = parseInt(host.getAttribute('data-price'), 10) || 0;
        add('o' + $$('.oadd').indexOf(o), nm, '', pr, 1);
      }
    });

    paint();
  }

  document.addEventListener('DOMContentLoaded', function () {
    $$('a[href^="https://wa.me/"]').forEach(function (a) {
      if (IS_ANDROID) a.setAttribute('href', waHref(''));
      a.setAttribute('rel', 'noopener');
    });
    load();
    buildRows();
    wire();
  });
})();
