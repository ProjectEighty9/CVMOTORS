/* CV Motors Ltd: site behaviour. No libraries needed. */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Mobile menu ---------- */

  var navToggle = $('.nav-toggle');
  var nav = $('#site-nav');

  function setNav(open) {
    navToggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
  }

  if (navToggle && nav) {
    navToggle.addEventListener('click', function () {
      setNav(navToggle.getAttribute('aria-expanded') !== 'true');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) setNav(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) {
        setNav(false);
        navToggle.focus();
      }
    });
  }

  /* ---------- Registration boxes ---------- */

  // Tidies "ab12cde" into "AB12 CDE" (current UK format); leaves other formats as typed, in capitals.
  function formatReg(value) {
    var v = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (/^[A-Z]{2}\d{2}[A-Z]{3}$/.test(v)) return v.slice(0, 4) + ' ' + v.slice(4);
    return v;
  }

  $$('.plate-input').forEach(function (input) {
    input.addEventListener('blur', function () { input.value = formatReg(input.value); });
  });

  /* ---------- Cars for sale (loaded from the database) ---------- */

  var config = window.CVM_CONFIG || {};
  var carList = $('#car-list');
  var carStatus = $('#car-list-status');
  var filterButtons = $$('.filter');
  var filterResult = $('#filter-result');

  var tests = {
    all: function () { return true; },
    auto: function (car) { return car.dataset.gearbox === 'automatic'; },
    seats: function (car) { return Number(car.dataset.seats) >= 7; },
    suv: function (car) { return car.dataset.body === 'suv'; },
    small: function (car) { return car.dataset.body === 'small'; }
  };

  function carsLabel(n) { return n === 1 ? '1 car' : n + ' cars'; }

  // Builds an element: el('p', { className: 'x' }, ['text', childEl])
  function el(tag, props, children) {
    var node = document.createElement(tag);
    Object.keys(props || {}).forEach(function (key) {
      if (key === 'dataset') Object.assign(node.dataset, props[key]);
      else if (key in node) node[key] = props[key];
      else node.setAttribute(key, props[key]);
    });
    (children || []).forEach(function (child) {
      if (child == null || child === false) return;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }

  function icon(name) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#icon-' + name);
    svg.appendChild(use);
    return svg;
  }

  function photoUrl(path) {
    return config.supabaseUrl + '/storage/v1/object/public/vehicle-photos/' +
      String(path).split('/').map(encodeURIComponent).join('/');
  }

  function money(n) { return '£' + Number(n).toLocaleString('en-GB'); }

  function gearboxLabel(v) {
    var type = v.transmission === 'automatic' ? 'automatic' : 'manual';
    return v.gears ? v.gears + '-speed ' + type : type.charAt(0).toUpperCase() + type.slice(1);
  }

  function carMedia(v, fullName) {
    var photos = v.photos || [];
    if (photos.length) {
      var index = 0;
      var img = el('img', {
        src: photoUrl(photos[0]), alt: fullName + ', photo 1 of ' + photos.length,
        loading: 'lazy', width: 800, height: 450
      });
      var media = el('div', { className: 'car__media car__media--photos' }, [img]);
      if (photos.length > 1) {
        var counter = el('span', { className: 'car__count', 'aria-hidden': 'true' }, ['1 / ' + photos.length]);
        var show = function (step) {
          index = (index + step + photos.length) % photos.length;
          img.src = photoUrl(photos[index]);
          img.alt = fullName + ', photo ' + (index + 1) + ' of ' + photos.length;
          counter.textContent = (index + 1) + ' / ' + photos.length;
        };
        var prev = el('button', { type: 'button', className: 'car__nav car__nav--prev', 'aria-label': 'Previous photo of the ' + fullName }, ['‹']);
        var next = el('button', { type: 'button', className: 'car__nav car__nav--next', 'aria-label': 'Next photo of the ' + fullName }, ['›']);
        prev.addEventListener('click', function () { show(-1); });
        next.addEventListener('click', function () { show(1); });
        media.appendChild(prev);
        media.appendChild(next);
        media.appendChild(counter);
      }
      return media;
    }
    if (v.video_id) {
      var thumb = 'https://i.ytimg.com/vi/' + encodeURIComponent(v.video_id) + '/';
      return el('div', { className: 'car__media' }, [
        el('button', { type: 'button', className: 'car__play', 'aria-label': 'Play the video of the ' + fullName }, [
          el('img', {
            src: thumb + 'mqdefault.jpg', srcset: thumb + 'mqdefault.jpg 320w, ' + thumb + 'maxresdefault.jpg 1280w',
            sizes: '(min-width: 75rem) 280px, (min-width: 40rem) 46vw, 92vw', alt: '', loading: 'lazy', width: 320, height: 180
          }),
          el('span', { className: 'car__play-icon' }, [icon('play')]),
          v.video_duration ? el('span', { className: 'car__duration' }, [v.video_duration]) : null
        ])
      ]);
    }
    return el('div', { className: 'car__media car__media--empty' }, [el('span', {}, ['Photos coming soon'])]);
  }

  function carItem(v) {
    var fullName = (v.year ? v.year + ' ' : '') + v.title;
    var enquire = fullName + (v.variant ? ' ' + v.variant.split(',')[0] : '') + (v.reg ? ' (' + v.reg + ')' : '');
    var tags = (v.tags || []).slice();
    if (v.seats >= 7 && tags.indexOf(v.seats + ' seats') === -1) tags.push(v.seats + ' seats');

    var specs = [
      ['Year', v.year], ['Mileage', v.mileage != null ? Number(v.mileage).toLocaleString('en-GB') + ' miles' : null],
      ['Colour', v.colour], ['Fuel', v.fuel], ['Gearbox', gearboxLabel(v)]
    ].filter(function (s) { return s[1] != null && s[1] !== ''; });

    return el('li', {
      className: 'car',
      dataset: { video: v.video_id || '', gearbox: v.transmission, seats: String(v.seats || ''), body: v.body }
    }, [
      el('article', {}, [
        carMedia(v, fullName),
        el('div', { className: 'car__body' }, [
          el('div', { className: 'car__tags' }, [
            v.reg ? el('span', { className: 'plate' }, [v.reg]) : null,
            v.status === 'reserved' ? el('span', { className: 'tag tag--reserved' }, ['Reserved']) : null
          ].concat(tags.map(function (t) { return el('span', { className: 'tag' }, [t]); }))),
          el('h3', { className: 'car__name' }, [v.title]),
          v.variant ? el('p', { className: 'car__variant' }, [v.variant]) : null,
          el('dl', { className: 'car__specs' }, specs.map(function (s) {
            return el('div', {}, [el('dt', {}, [s[0]]), el('dd', {}, [String(s[1])])]);
          })),
          v.description ? el('details', { className: 'car__more' }, [
            el('summary', {}, ['More about this car']),
            el('p', {}, [v.description])
          ]) : null,
          el('div', { className: 'car__foot' }, [
            v.price != null ? el('p', { className: 'car__price' }, [money(v.price)]) : null,
            el('button', { type: 'button', className: 'btn btn--primary btn--small', dataset: { enquire: enquire } }, ['Ask about this car']),
            v.video_id ? el('a', {
              className: 'car__yt', href: 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.video_id),
              target: '_blank', rel: 'noopener'
            }, ['Watch on YouTube']) : null
          ])
        ])
      ])
    ]);
  }

  function applyFilter(button) {
    var cars = $$('.car', carList);
    var test = tests[button.dataset.filter] || tests.all;
    filterButtons.forEach(function (b) { b.setAttribute('aria-pressed', String(b === button)); });
    var shown = 0;
    cars.forEach(function (car) {
      var match = test(car);
      car.hidden = !match;
      if (match) shown += 1;
    });
    if (filterResult) {
      filterResult.textContent = button.dataset.filter === 'all'
        ? 'Showing all ' + carsLabel(cars.length)
        : 'Showing ' + carsLabel(shown) + ' of ' + cars.length;
    }
  }

  function setUpFilters() {
    var cars = $$('.car', carList);
    filterButtons.forEach(function (button) {
      var test = tests[button.dataset.filter] || tests.all;
      var count = cars.filter(test).length;
      var countEl = $('.count', button);
      if (countEl) countEl.textContent = '(' + count + ')';
      button.hidden = cars.length === 0 || (count === 0 && button.dataset.filter !== 'all');
    });
    if (filterResult) filterResult.textContent = cars.length ? 'Showing all ' + carsLabel(cars.length) : '';
  }

  filterButtons.forEach(function (button) {
    button.addEventListener('click', function () { applyFilter(button); });
  });

  function showCarMessage(text) {
    if (carStatus) {
      carStatus.textContent = text;
      carStatus.hidden = !text;
    }
  }

  function loadCars() {
    if (!carList) return;
    if (!config.supabaseUrl || !config.supabaseKey) {
      showCarMessage('Our latest cars are on YouTube while this list is being set up. Call 07360 517778 to ask about any car.');
      setUpFilters();
      carList.removeAttribute('aria-busy');
      return;
    }
    var url = config.supabaseUrl + '/rest/v1/vehicles?select=*' +
      '&status=in.(for_sale,reserved)&order=sort_order.asc,created_at.desc';
    fetch(url, { headers: { apikey: config.supabaseKey } })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (rows) {
        carList.replaceChildren.apply(carList, rows.map(carItem));
        showCarMessage(rows.length ? '' : 'No cars listed right now. New cars arrive every week, so call 07360 517778 or check our YouTube channel.');
        setUpFilters();
      })
      .catch(function () {
        showCarMessage('The car list could not load just now. Refresh the page, or call 07360 517778 to ask what is in stock.');
        setUpFilters();
      })
      .then(function () { carList.removeAttribute('aria-busy'); });
  }

  loadCars();

  /* ---------- Play a car's video in place ---------- */

  if (carList) {
    carList.addEventListener('click', function (e) {
      var button = e.target.closest('.car__play');
      if (!button) return;
      var car = button.closest('.car');
      var id = car.dataset.video;
      var name = $('.car__name', car).textContent;
      var iframe = document.createElement('iframe');
      iframe.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0';
      iframe.title = 'Walkaround video: ' + name;
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      iframe.allowFullscreen = true;
      button.replaceWith(iframe);
      iframe.focus();
    });
  }

  /* ---------- Contact form ---------- */

  var form = $('#contact-form');
  var topic = $('#cf-topic');
  var carField = $('#cf-car');
  var regField = $('#cf-reg');
  var dateField = $('#cf-date');
  var nameField = $('#cf-name');
  var messageField = $('#cf-message');
  var formStatus = $('#form-status');
  var lastPrefill = '';

  function updateTopicFields() {
    $$('[data-show-for]', form).forEach(function (el) {
      el.hidden = el.dataset.showFor.split(' ').indexOf(topic.value) === -1;
    });
  }

  function goToForm(focusEl) {
    $('#contact').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    focusEl.focus({ preventScroll: true });
  }

  function todayISO() {
    var d = new Date();
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function formatDate(iso) {
    var parts = iso.split('-').map(Number);
    var d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  function setError(input, message) {
    var error = document.getElementById(input.id + '-error');
    if (error) error.textContent = message || '';
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  if (form) {
    updateTopicFields();
    topic.addEventListener('change', updateTopicFields);
    if (dateField) dateField.min = todayISO();

    // "Ask about this car" buttons fill in the form
    // (cars are added after the page loads, so listen on the whole page)
    document.addEventListener('click', function (e) {
      var button = e.target.closest('[data-enquire]');
      if (!button) return;
      var car = button.dataset.enquire;
      topic.value = 'car';
      updateTopicFields();
      carField.value = car;
      if (!messageField.value.trim() || messageField.value === lastPrefill) {
        lastPrefill = 'Is the ' + car + ' still available? I would like to come and see it.';
        messageField.value = lastPrefill;
      }
      goToForm(nameField);
    });

    // Workshop "Book your car in" box
    var quickBook = $('#quick-book');
    if (quickBook) {
      quickBook.addEventListener('submit', function (e) {
        e.preventDefault();
        topic.value = 'workshop';
        updateTopicFields();
        regField.value = formatReg($('#qb-reg').value);
        goToForm(regField.value ? messageField : regField);
      });
    }

    // Clear an error as soon as the field is fixed
    [nameField, messageField].forEach(function (input) {
      input.addEventListener('input', function () {
        if (input.getAttribute('aria-invalid') === 'true' && input.value.trim()) setError(input, '');
      });
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      formStatus.textContent = '';

      var invalid = [];
      if (!nameField.value.trim()) { setError(nameField, 'Enter your name'); invalid.push(nameField); }
      else setError(nameField, '');
      if (!messageField.value.trim()) { setError(messageField, 'Tell us what you need help with'); invalid.push(messageField); }
      else setError(messageField, '');
      if (invalid.length) { invalid[0].focus(); return; }

      var lines = ['Hi CV Motors, this is ' + nameField.value.trim() + '.'];
      if (topic.value === 'car' && carField.value.trim()) {
        lines.push('Car: ' + carField.value.trim());
      }
      if (topic.value === 'workshop') {
        var reg = formatReg(regField.value);
        lines.push('Servicing or repairs' + (reg ? ' for ' + reg : ''));
        if (dateField.value) lines.push('Drop-off: ' + formatDate(dateField.value));
      }
      lines.push('', messageField.value.trim());

      var url = 'https://wa.me/' + form.dataset.whatsapp + '?text=' + encodeURIComponent(lines.join('\n'));
      var opened = window.open(url, '_blank', 'noopener');
      if (opened === null) {
        window.location.href = url;
      } else {
        formStatus.textContent = 'WhatsApp has opened with your message. Press send there to reach us.';
      }
    });
  }

  /* ---------- Opening hours and "open now" ---------- */

  var dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function parseSlot(text) {
    var m = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(String(text || '').trim());
    return m ? [Number(m[1]) * 60 + Number(m[2]), Number(m[3]) * 60 + Number(m[4])] : null;
  }

  function formatTime(minutes) {
    var h = Math.floor(minutes / 60);
    var m = minutes % 60;
    var h12 = h % 12 || 12;
    return h12 + (m ? ':' + String(m).padStart(2, '0') : '') + (h >= 12 ? 'pm' : 'am');
  }

  // Time at the garage (UK), whatever the visitor's own time zone
  function ukNow() {
    try {
      var parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/London', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
      }).formatToParts(new Date());
      var get = function (type) { return parts.filter(function (p) { return p.type === type; })[0].value; };
      var day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
      if (day === -1) throw new Error('weekday');
      return { day: day, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
    } catch (err) {
      var d = new Date();
      return { day: d.getDay(), minutes: d.getHours() * 60 + d.getMinutes() };
    }
  }

  var rows = $$('#hours tbody tr');
  if (rows.length) {
    var schedule = { sales: {}, workshop: {}, appointment: {} };
    rows.forEach(function (row) {
      var day = Number(row.dataset.day);
      schedule.sales[day] = parseSlot(row.dataset.sales);
      schedule.workshop[day] = parseSlot(row.dataset.workshop);
      schedule.appointment[day] = row.dataset.appointment === 'true';
    });

    var now = ukNow();

    var todayRow = rows.filter(function (row) { return Number(row.dataset.day) === now.day; })[0];
    if (todayRow) {
      todayRow.classList.add('is-today');
      var tag = document.createElement('span');
      tag.className = 'today-tag';
      tag.textContent = 'Today';
      $('th', todayRow).appendChild(tag);
    }

    var describe = function (dept, label) {
      var slot = schedule[dept][now.day];
      if (slot && now.minutes >= slot[0] && now.minutes < slot[1]) {
        return { open: true, text: label + ' open until ' + formatTime(slot[1]) + ' today' };
      }
      // Days with no set hours that still take bookings, such as Sunday
      if (!slot && schedule.appointment[now.day]) {
        return { open: false, text: label + ' by appointment only today, call to book' };
      }
      for (var i = 0; i < 8; i++) {
        var d = (now.day + i) % 7;
        var s = schedule[dept][d];
        if (!s) continue;
        if (i === 0 && now.minutes >= s[0]) continue;
        var when = i === 0 ? 'today' : i === 1 ? 'tomorrow' : dayNames[d];
        return { open: false, text: label + ' closed now, opens ' + when + ' at ' + formatTime(s[0]) };
      }
      return null;
    };

    var statusList = $('#open-status');
    var items = [describe('sales', 'Sales'), describe('workshop', 'Workshop')].filter(Boolean);
    if (statusList && items.length) {
      statusList.innerHTML = '';
      items.forEach(function (item) {
        var li = document.createElement('li');
        var dot = document.createElement('span');
        dot.className = 'status-dot' + (item.open ? ' is-open' : '');
        dot.setAttribute('aria-hidden', 'true');
        li.appendChild(dot);
        li.appendChild(document.createTextNode(item.text));
        statusList.appendChild(li);
      });
    }
  }

  /* ---------- Footer year ---------- */

  var year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
