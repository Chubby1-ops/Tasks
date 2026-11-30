const $ = (s, r = document) => r.querySelector(s);

const store = {
  get() {
    try {
      return JSON.parse(localStorage.getItem("task_demo_v1") || "null");
    } catch {
      return null;
    }
  },

  set(v) {
    localStorage.setItem("task_demo_v1", JSON.stringify(v));
  }
};

let user = store.get();
let page = "landing";
let quizState = null;
let readState = null;
let cooldownTimer = null;
let quizTimer = null;
let chart = null;

const today = () => new Date().toISOString().slice(0, 10);

const fmt = (n) =>
  Number(n || 0).toLocaleString("en-NG", {
    maximumFractionDigits: 1
  });

const rand = (arr) =>
  arr[Math.floor(Math.random() * arr.length)];

const code = (n = 4) =>
  Array.from(
    { length: n },
    () => Math.random().toString(36).slice(2, 3).toUpperCase()
  ).join("");


function makeUser(name, ref = null) {
  const recovery =
    `${rand(["APPLE", "MANGO", "RIVER", "GREEN", "NOVA", "CLOUD"])}-` +
    `${rand(["STONE", "LION", "BLOOM", "STAR", "OCEAN", "PEARL"])}-` +
    `2026-${code(4)}`;

  const referral =
    `${name.toLowerCase().replace(/[^a-z0-9]/g, "")}-${code(4)}`;

  return {
    username: name,
    points: 0,
    recovery,
    referral,
    created: Date.now(),
    lastCheckin: null,
    lastTaskAt: 0,
    day: today(),

    daily: {
      ads: 0,
      quiz: 0,
      read: 0,
      big: 0
    },

    hourSpin: null,
    claimedPassages: [],
    usedQuestions: [],

    history: {
      [today()]: 0
    },

    referrer: ref,
    referralPaid: false,
    streak: 0
  };
}


function cloudSave() {
  try {
    if (
      user &&
      typeof db !== "undefined" &&
      db
    ) {
      db.collection("users")
        .doc(user.username.toLowerCase())
        .set(JSON.parse(JSON.stringify(user)));
    }
  } catch (e) {
    console.log("cloud save skipped", e);
  }
}


async function cloudGet(username) {
  try {
    if (
      typeof db === "undefined" ||
      !db
    ) {
      return null;
    }

    const doc = await db
      .collection("users")
      .doc(username.toLowerCase())
      .get();

    return doc.exists
      ? doc.data()
      : null;
  } catch {
    return null;
  }
}


function save() {
  if (user) {
    store.set(user);
    cloudSave();
  }
}


function toast(msg) {
  const t = $("#toast");

  if (!t) return;

  t.textContent = msg;
  t.classList.add("show");

  setTimeout(() => {
    t.classList.remove("show");
  }, 2600);
}


function addPoints(
  n,
  label = "Task completed"
) {
  user.points =
    +(user.points + n).toFixed(1);

  user.history[today()] =
    (user.history[today()] || 0) + n;

  user.lastTaskAt = Date.now();

  save();

  toast(
    `+${n} point${n === 1 ? "" : "s"} · ${label}`
  );

  render();
}


function resetDay() {
  if (
    user &&
    user.day !== today()
  ) {
    user.day = today();

    user.daily = {
      ads: 0,
      quiz: 0,
      read: 0,
      big: 0
    };

    user.usedQuestions = [];

    save();
  }
}


function canTask() {
  return (
    Date.now() - user.lastTaskAt >= 20000
  );
}


function remaining() {
  return Math.max(
    0,
    20000 -
      (Date.now() - user.lastTaskAt)
  );
}


function cooldownHTML() {
  return `
    <div class="card">
      <div class="row">
        <b>Next task available in</b>

        <span
          class="timer"
          id="cooldown"
        >
          20s
        </span>
      </div>

      <div class="ad-slot">
        <div>
          <strong>
            AD ZONE · COOLDOWN
          </strong>

          Approved ad placement placeholder
        </div>
      </div>
    </div>
  `;
}


function ad(id, label) {
  return `
    <div
      class="ad-slot"
      id="monetag-zone-${id}"
    >
      <div>
        <strong>
          MONETAG ZONE ${id} · ${label}
        </strong>

        Paste the approved body-zone code here when supplied by Monetag.
      </div>
    </div>
  `;
}


function startCooldownTicker() {
  clearInterval(cooldownTimer);

  cooldownTimer = setInterval(() => {
    const el = $("#cooldown");

    if (!el) {
      clearInterval(cooldownTimer);
      return;
    }

    const r = remaining();

    if (r <= 0) {
      clearInterval(cooldownTimer);
      render();
      return;
    }

    el.textContent =
      Math.ceil(r / 1000) + "s";
  }, 1000);
}


function shell(
  content,
  nav = true
) {
  const app = $("#app");

  if (!app) return;

  const navigation = [
    ["home", "⌂", "Home"],
    ["tasks", "▦", "Tasks"],
    ["output", "↗", "Output"],
    ["profile", "◉", "Profile"]
  ];

  app.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <div class="brand">
          T<span>A</span>SK
        </div>

        <div class="top-user">
          ${
            user
              ? `<strong>@${user.username}</strong> ${fmt(user.points)} points`
              : "Simple rewards demo"
          }
        </div>
      </header>

      ${content}

      ${
        page !== "output"
          ? ad(6, "BOTTOM BANNER")
          : ""
      }

      ${
        nav && user
          ? `
              <nav class="bottom-nav">
                ${navigation
                  .map(
                    ([p, icon, label]) => `
                      <button
                        class="nav-item ${page === p ? "active" : ""}"
                        data-page="${p}"
                      >
                        <span>${icon}</span>
                        <span>${label}</span>
                      </button>
                    `
                  )
                  .join("")}
              </nav>
            `
          : ""
      }
    </div>
  `;

  document
    .querySelectorAll("[data-page]")
    .forEach((button) => {
      button.onclick = () =>
        go(button.dataset.page);
    });

  document
    .querySelectorAll("[data-back]")
    .forEach((button) => {
      button.onclick = () =>
        go(button.dataset.back);
    });

  if (page === "output") {
    drawOutput();
  }

  if (
    page === "home" &&
    remaining() > 0
  ) {
    startCooldownTicker();
  }
}


function go(destination) {
  clearInterval(quizTimer);

  page = destination;

  render();
}


function head(
  title,
  back = "home"
) {
  return `
    <div class="page-head">
      <button
        class="back"
        data-back="${back}"
      >
        ‹
      </button>

      <h1>${title}</h1>
    </div>
  `;
}


function render() {
  if (!user) {
    page = "landing";

    landing();

    return;
  }

  if (page === "landing") {
    page = "home";
  }

  const pages = {
    home,
    tasks,
    output,
    profile,
    vip
  };

  const renderer =
    pages[page] || home;

  renderer();
}


function landing() {
  shell(
    `
      <main class="content">
        <section class="hero">
          <div class="hero-mark">
            T
          </div>

          <h1>
            Make every day<br>
            <em>count.</em>
          </h1>

          <p>
            Build positive habits,
            learn something new and
            track your progress with TASK.
          </p>
        </section>

        <div class="card">
          <h2 class="section-title">
            Get started
          </h2>

          <button
            class="primary"
            id="signupBtn"
          >
            Create your account
          </button>

          <button
            class="secondary"
            style="width:100%;margin-top:10px"
            id="recoverBtn"
          >
            Recover old account
          </button>

          <p
            class="muted"
            style="text-align:center;margin:13px 0 0"
          >
            Username only ·
            No password required in this demo
          </p>
        </div>

        <div class="notice">
          Demo notice:
          points are stored only in this browser.
          They have no cash value and cannot
          be independently verified.
        </div>
      </main>
    `,
    false
  );

  $("#signupBtn").onclick =
    () => authForm("signup");

  $("#recoverBtn").onclick =
    () => authForm("recover");
}


function authForm(mode) {
  const signup =
    mode === "signup";

  shell(
    `
      <main class="content">
        <div class="page-head">
          <button
            class="back"
            id="authBack"
          >
            ‹
          </button>

          <h1>
            ${
              signup
                ? "Create account"
                : "Recover account"
            }
          </h1>
        </div>

        <div class="card">
          <label class="label">
            USERNAME
          </label>

          <input
            id="username"
            class="field"
            placeholder="Choose a unique username"
            maxlength="20"
            autocomplete="off"
          >

          ${
            signup
              ? ""
              : `
                  <label class="label">
                    RECOVERY CODE
                  </label>

                  <input
                    id="recovery"
                    class="field"
                    placeholder="Enter your recovery code"
                    autocomplete="off"
                  >
                `
          }

          <button
            class="primary"
            id="authSubmit"
          >
            ${
              signup
                ? "Create account"
                : "Recover account"
            }
          </button>

          <p class="muted">
            Use 3–20 letters,
            numbers or underscores.
          </p>
        </div>

        <div class="notice">
          Use the same username +
          recovery code on another
          device to load from the cloud.
        </div>
      </main>
    `,
    false
  );

  $("#authBack").onclick =
    landing;

  $("#authSubmit").onclick =
    async () => {
      const name =
        $("#username").value.trim();

      if (
        !/^[a-zA-Z0-9_]{3,20}$/.test(name)
      ) {
        toast(
          "Username must be 3–20 letters, numbers or underscores."
        );

        return;
      }

      if (signup) {
        const taken =
          await cloudGet(name);

        if (taken) {
          toast(
            "That username already exists. Try another or Recover."
          );

          return;
        }

        if (store.get()) {
          toast(
            "You already have an account on this device."
          );

          return;
        }

        user = makeUser(
          name,
          new URLSearchParams(
            location.search
          ).get("ref")
        );

        save();

        toast(
          "Account created. Save your recovery code."
        );

        go("profile");
      } else {
        const recoveryCode =
          $("#recovery")
            .value
            .trim()
            .toUpperCase();

        const existing =
          store.get();

        if (
          existing &&
          existing.username.toLowerCase() ===
            name.toLowerCase() &&
          existing.recovery ===
            recoveryCode
        ) {
          user = existing;

          toast(
            "Account recovered."
          );

          go("home");

          return;
        }

        toast(
          "Checking cloud..."
        );

        const cloudUser =
          await cloudGet(name);

        if (
          cloudUser &&
          cloudUser.recovery ===
            recoveryCode
        ) {
          user = cloudUser;

          save();

          toast(
            "Account recovered from cloud."
          );

          go("home");
        } else {
          toast(
            "Account or recovery code not found."
          );
        }
      }
    };
}


function home() {
  resetDay();

  const percentage =
    Math.min(
      100,
      user.points % 100
    );

  shell(`
    <main class="content">
      <div
        class="row"
        style="margin-bottom:14px"
      >
        <div>
          <div class="muted">
            Welcome back,
          </div>

          <h2
            style="font:700 21px Poppins;margin:3px 0"
          >
            @${user.username}
          </h2>
        </div>

        <span class="pill">
          ● Active
        </span>
      </div>

      <section class="balance">
        <small>
          YOUR TOTAL POINTS
        </small>

        <div class="points">
          ${fmt(user.points)}

          <span style="font-size:15px">
            pts
          </span>
        </div>

        <div class="balance-foot">
          <span>
            Keep building your streak
          </span>

          <span>
            ✦ TASK
          </span>
        </div>
      </section>

      <div class="stats">
        <div class="stat">
          <span class="muted">
            🔥 Current streak
          </span>

          <b>
            ${user.streak || 0} days
          </b>
        </div>

        <div class="stat">
          <span class="muted">
            🎯 Daily progress
          </span>

          <b>
            ${Math.round(percentage)}%
          </b>
        </div>
      </div>

      <div class="card">
        <div class="row">
          <b
            class="section-title"
            style="margin:0"
          >
            Your progress
          </b>

          <span class="muted">
            ${Math.round(percentage)}%
          </span>
        </div>

        <div class="progress">
          <span
            style="width:${percentage}%"
          ></span>
        </div>

        <small class="muted">
          Progress indicator for your
          demo points balance.
        </small>
      </div>

      ${ad(1, "DASHBOARD BANNER")}

      <div
        class="row"
        style="margin:20px 0 12px"
      >
        <h3
          class="section-title"
          style="margin:0"
        >
          Quick actions
        </h3>

        <button
          class="small-btn"
          id="allTasks"
        >
          See all →
        </button>
      </div>

      <div class="task-list">
        <div class="task">
          <div class="task-icon">
            ☀️
          </div>

          <div class="task-info">
            <b>
              Daily check-in
            </b>

            <small>
              Claim your daily point
            </small>
          </div>

          <button
            class="secondary"
            id="checkin"
          >
            Claim
          </button>
        </div>

        <div class="task">
          <div class="task-icon">
            🎡
          </div>

          <div class="task-info">
            <b>
              Spin & Win
            </b>

            <small>
              Once every hour
            </small>
          </div>

          <button
            class="secondary"
            id="spinQuick"
          >
            Spin
          </button>
        </div>
      </div>

      ${
        remaining() > 0
          ? cooldownHTML()
          : ""
      }
    </main>
  `);

  $("#allTasks").onclick =
    () => go("tasks");

  $("#checkin").onclick =
    checkin;

  $("#spinQuick").onclick =
    spin;
}


function checkin() {
  if (
    user.lastCheckin === today()
  ) {
    toast(
      "Daily check-in already claimed."
    );

    return;
  }

  if (!canTask()) {
    toast(
      "Please wait for your cooldown."
    );

    return;
  }

  user.lastCheckin =
    today();

  user.streak =
    (user.streak || 0) + 1;

  save();

  addPoints(
    1,
    "Daily check-in"
  );
}


function tasks() {
  resetDay();

  const taskItems = [
    [
      "☀️",
      "Daily Check-in",
      "1 point · Once per day",
      "checkinTask",
      "Open"
    ],
    [
      "📣",
      "Daily Ad Task",
      `1 point · ${user.daily.ads}/5 today`,
      "adTask",
      "Open"
    ],
    [
      "🎡",
      "Spin & Win",
      "1 spin per hour",
      "spinTask",
      "Open"
    ],
    [
      "🧠",
      "Quick Quiz",
      `10 questions · Score 7+ · ${user.daily.quiz}/3 today`,
      "quizTask",
      "Start"
    ],
    [
      "📖",
      "Read & Earn",
      `Read then answer 3 questions · ${user.daily.read}/3 today`,
      "readTask",
      "Read"
    ],
    [
      "💎",
      "Bigger Gains",
      `Extra activity · ${user.daily.big}/2 today`,
      "vipTask",
      "Explore"
    ]
  ];

  shell(`
    <main class="content">
      ${head("Tasks")}

      <p class="muted">
        Small activities.
        Clear limits.
        Steady progress.
      </p>

      ${
        remaining() > 0
          ? cooldownHTML()
          : ""
      }

      <div class="task-list">
        ${taskItems
          .map(
            (item) => `
              <div class="task">
                <div class="task-icon">
                  ${item[0]}
                </div>

                <div class="task-info">
                  <b>
                    ${item[1]}
                  </b>

                  <small>
                    ${item[2]}
                  </small>
                </div>

                <button
                  class="secondary"
                  id="${item[3]}"
                >
                  ${item[4]}
                </button>
              </div>
            `
          )
          .join("")}
      </div>

      ${ad(2, "TASKS PAGE BANNER")}
    </main>
  `);

  $("#checkinTask").onclick =
    checkin;

  $("#adTask").onclick =
    () => {
      if (
        user.daily.ads >= 5
      ) {
        toast(
          "Daily limit reached."
        );

        return;
      }

      if (!canTask()) {
        toast(
          "Cooldown active."
        );

        return;
      }

      user.daily.ads++;

      save();

      addPoints(
        1,
        "Daily activity"
      );
    };

  $("#spinTask").onclick =
    spin;

  $("#quizTask").onclick =
    startQuiz;

  $("#readTask").onclick =
    startRead;

  $("#vipTask").onclick =
    () => go("vip");
}


function spin() {
  if (!canTask()) {
    toast(
      "Cooldown active."
    );

    return;
  }

  const hour =
    new Date()
      .toISOString()
      .slice(0, 13);

  if (
    user.hourSpin === hour
  ) {
    toast(
      "You have used this hour's spin."
    );

    return;
  }

  user.hourSpin = hour;

  const reward =
    rand([
      0.5,
      1,
      1.5,
      2
    ]);

  save();

  addPoints(
    reward,
    "Spin reward"
  );
}


function startQuiz() {
  if (
    user.daily.quiz >= 3
  ) {
    toast(
      "Daily quiz limit reached."
    );

    return;
  }

  if (!canTask()) {
    toast(
      "Cooldown active."
    );

    return;
  }

  const questions =
    window.TASK_QUESTIONS || [];

  const available =
    questions
      .map(
        (question, index) => ({
          question,
          index
        })
      )
      .filter(
        (item) =>
          !user.usedQuestions.includes(
            item.index
          )
      );

  if (
    available.length < 10
  ) {
    toast(
      "Not enough unused questions in the starter bank."
    );

    return;
  }

  const chosen =
    available
      .sort(
        () =>
          Math.random() - 0.5
      )
      .slice(0, 10)
      .map(
        (item) =>
          item.question
      );

  chosen.forEach(
    (question) => {
      question._opts =
        question.o
          .map(
            (value, index) => ({
              value,
              correct:
                index === question.a
            })
          )
          .sort(
            () =>
              Math.random() - 0.5
          );
    }
  );

  quizState = {
    chosen,
    index: 0,
    score: 0,
    selected: null,
    seconds: 15
  };

  showQuestion();
}


function showQuestion() {
  clearInterval(quizTimer);

  quizState.seconds = 15;

  const question =
    quizState.chosen[
      quizState.index
    ];

  shell(
    `
      <main class="content">
        ${head("Quick Quiz", "tasks")}

        <div class="card">
          <div class="row">
            <span class="pill">
              QUESTION
                           ${quizState.index + 1}/10
            </span>

            <span
              class="timer"
              id="qTimer"
            >
              15s
            </span>
          </div>

          <div class="progress">
            <span
              style="width:${
                (quizState.index + 1) * 10
              }%"
            ></span>
          </div>

          <p class="question">
            ${question.q}
          </p>

          <div id="options">
            ${question._opts
              .map(
                (option, index) => `
                  <button
                    class="option"
                    data-opt="${index}"
                  >
                    ${String.fromCharCode(
                      65 + index
                    )}.
                    ${option.value}
                  </button>
                `
              )
              .join("")}
          </div>

          <button
            class="primary"
            id="nextQ"
            disabled
          >
            Continue
          </button>
        </div>

        <p class="muted">
          A question is marked
          incorrect when its timer expires.
        </p>
      </main>
    `,
    false
  );

  let selected = null;
  let done = false;

  document
    .querySelectorAll("[data-opt]")
    .forEach((button) => {
      button.onclick = () => {
        if (done) return;

        selected =
          Number(button.dataset.opt);

        document
          .querySelectorAll(".option")
          .forEach((option) => {
            option.classList.remove("selected");
          });

        button.classList.add("selected");

        $("#nextQ").disabled = false;
      };
    });

  const finish = () => {
    if (done) return;

    done = true;

    clearInterval(quizTimer);

    if (
      selected !== null &&
      question._opts[selected] &&
      question._opts[selected].correct
    ) {
      quizState.score++;
    }

    const originalIndex =
      (window.TASK_QUESTIONS || []).indexOf(question);

    if (
      originalIndex >= 0 &&
      !user.usedQuestions.includes(originalIndex)
    ) {
      user.usedQuestions.push(originalIndex);
    }

    quizState.index++;

    if (quizState.index === 10) {
      endQuiz();
    } else {
      showQuestion();
    }
  };

  $("#nextQ").onclick = finish;

  quizTimer = setInterval(() => {
    quizState.seconds--;

    const timer = $("#qTimer");

    if (timer) {
      timer.textContent = quizState.seconds + "s";
    }

    if (quizState.seconds <= 0) {
      finish();
    }
  }, 1000);
}


function endQuiz() {
  clearInterval(quizTimer);

  user.daily.quiz++;

  const won = quizState.score >= 7;
  const score = quizState.score;

  if (won) {
    user.points =
      +(user.points + 2).toFixed(1);

    user.history[today()] =
      (user.history[today()] || 0) + 2;

    user.lastTaskAt = Date.now();
  }

  save();

  shell(
    `
      <main class="content">
        ${head("Quiz result", "tasks")}

        <div
          class="card"
          style="text-align:center;padding:28px"
        >
          <div style="font-size:44px">
            ${won ? "🏆" : "📚"}
          </div>

          <h2 class="section-title">
            ${won ? "Well done!" : "Keep practising"}
          </h2>

          <div
            class="points"
            style="color:var(--deep)"
          >
            ${score}/10
          </div>

          <p class="muted">
            ${
              won
                ? "You reached the passing score and earned 2 points."
                : "You need 7 correct answers to earn points."
            }
          </p>

          <button
            class="primary"
            id="quizDone"
          >
            Continue
          </button>
        </div>
      </main>
    `,
    false
  );

  $("#quizDone").onclick =
    () => go("tasks");
}


function startRead() {
  if (user.daily.read >= 3) {
    toast("Daily reading limit reached.");
    return;
  }

  if (!canTask()) {
    toast("Cooldown active.");
    return;
  }

  const pool =
    (window.TASK_PASSAGES || []).filter(
      (passage) =>
        !user.claimedPassages.includes(passage.id)
    );

  if (!pool.length) {
    toast(
      "You have completed the starter reading library."
    );
    return;
  }

  readState = {
    passage: rand(pool),
    seconds: 60
  };

  showRead();
}


function showRead() {
  const passage = readState.passage;

  shell(
    `
      <main class="content">
        ${head("Read & Earn", "tasks")}

        <article class="card">
          <span class="pill">
            60 SECOND READING
          </span>

          <h2
            class="section-title"
            style="margin-top:14px"
          >
            ${passage.title}
          </h2>

          <p
            class="muted"
            style="font-size:14px;color:#405348"
          >
            ${passage.body}
          </p>

          <div class="row">
            <span class="muted">
              Reading time remaining
            </span>

            <b
              class="timer"
              id="readTimer"
            >
              60s
            </b>
          </div>

          <button
            class="primary"
            id="readContinue"
            disabled
          >
            Continue to questions
          </button>
        </article>
      </main>
    `,
    false
  );

  let seconds = 60;

  const timer = setInterval(() => {
    seconds--;

    const timerElement =
      $("#readTimer");

    if (timerElement) {
      timerElement.textContent =
        seconds + "s";
    }

    if (seconds <= 0) {
      clearInterval(timer);

      const button =
        $("#readContinue");

      if (button) {
        button.disabled = false;
      }
    }
  }, 1000);

  $("#readContinue").onclick = () => {
    clearInterval(timer);
    readQuestions();
  };
}


function readQuestions() {
  const passage = readState.passage;

  let index = 0;
  let score = 0;

  function show() {
    const question =
      passage.questions[index];

    shell(
      `
        <main class="content">
          ${head("Reading check", "tasks")}

          <div class="card">
            <span class="pill">
              QUESTION ${index + 1}/3
            </span>

            <p class="question">
              ${question.q}
            </p>

            ${question.o
              .map(
                (option, optionIndex) => `
                  <button
                    class="option"
                    data-read="${optionIndex}"
                  >
                    ${String.fromCharCode(
                      65 + optionIndex
                    )}.
                    ${option}
                  </button>
                `
              )
              .join("")}

            <button
              class="primary"
              id="readNext"
              disabled
            >
              Continue
            </button>
          </div>
        </main>
      `,
      false
    );

    let choice = null;

    document
      .querySelectorAll("[data-read]")
      .forEach((button) => {
        button.onclick = () => {
          choice =
            Number(button.dataset.read);

          document
            .querySelectorAll(".option")
            .forEach((option) => {
              option.classList.remove("selected");
            });

          button.classList.add("selected");

          $("#readNext").disabled = false;
        };
      });

    $("#readNext").onclick = () => {
      if (question.a === choice) {
        score++;
      }

      index++;

      if (index < 3) {
        show();
        return;
      }

      user.daily.read++;

      if (
        !user.claimedPassages.includes(
          passage.id
        )
      ) {
        user.claimedPassages.push(
          passage.id
        );
      }

      if (score === 3) {
        user.points =
          +(user.points + 1).toFixed(1);

        user.history[today()] =
          (user.history[today()] || 0) + 1;

        user.lastTaskAt = Date.now();
      }

      save();

      shell(
        `
          <main class="content">
            ${head("Reading result", "tasks")}

            <div class="card">
              <h2 class="section-title">
                ${score}/3 correct
              </h2>

              <p class="muted">
                ${
                  score === 3
                    ? "You earned 1 point."
                    : "Read carefully and try another passage next time."
                }
              </p>

              <button
                class="primary"
                id="readDone"
              >
                Continue
              </button>
            </div>
          </main>
        `,
        false
      );

      $("#readDone").onclick =
        () => go("tasks");
    };
  }

  show();
}


function vip() {
  resetDay();

  shell(`
    <main class="content">
      ${head("Bigger Gains", "tasks")}

      <div class="balance">
        <small>
          EXTRA ACTIVITY
        </small>

        <div class="points">
          VIP Zone
        </div>

        <div class="balance-foot">
          <span>
            Up to 2 activities daily
          </span>

          <span>✦</span>
        </div>
      </div>

      ${ad(7, "VIP BANNER A")}
      ${ad(8, "VIP BANNER B")}

      <div class="card">
        <h3 class="section-title">
          Daily bonus activity
        </h3>

        <p class="muted">
          Complete a short learning reflection
          to collect a demo point.
          Limit: 2 per day.
        </p>

        <button
          class="primary"
          id="vipClaim"
          ${
            user.daily.big >= 2
              ? "disabled"
              : ""
          }
        >
          Complete activity · +1 point
        </button>
      </div>

      <div class="notice">
        VIP activities are demo interactions.
        No purchase, deposit or payment is required.
      </div>
    </main>
  `);

  $("#vipClaim").onclick = () => {
    if (user.daily.big >= 2) {
      toast("Daily limit reached.");
      return;
    }

    if (!canTask()) {
      toast("Cooldown active.");
      return;
    }

    user.daily.big++;

    save();

    addPoints(
      1,
      "Bigger Gains activity"
    );
  };
}


function profile() {
  const referralLink =
    location.origin +
    location.pathname +
    "?ref=" +
    encodeURIComponent(
      "@" + user.referral
    );

  shell(`
    <main class="content">
      ${head("Profile")}

      <div class="card">
        <div class="row">
          <div>
            <div class="muted">
              YOUR USERNAME
            </div>

            <h2
              style="font:700 21px Poppins;margin:4px 0"
            >
              @${user.username}
            </h2>
          </div>

          <span class="pill">
            Verified locally
          </span>
        </div>

        <p class="muted">
          Username is fixed for
          this browser profile.
        </p>
      </div>

      <div class="card">
        <div class="muted">
          TOTAL POINTS
        </div>

        <div
          class="points"
          style="color:var(--deep)"
        >
          ${fmt(user.points)}
        </div>
      </div>

      <div class="card">
        <h3 class="section-title">
          Your referral link
        </h3>

        <div
          class="code-box"
          id="refLink"
        >
          ${referralLink}
        </div>

        <button
          class="secondary"
          id="copyRef"
          style="margin-top:12px"
        >
          Copy referral link
        </button>

        <p class="muted">
          Referral rewards are shown
          as a UI concept only.
        </p>
      </div>

      <div class="card">
        <h3 class="section-title">
          Recovery code
        </h3>

        <div class="code-box">
          ${user.recovery}
        </div>

        <p class="muted">
          Keep this code private.
          Use it to restore on another device.
        </p>

        <button
          class="secondary"
          id="copyRecovery"
        >
          Copy recovery code
        </button>
      </div>

      <div class="card">
        <button
          class="secondary"
          id="logout"
          style="width:100%"
        >
          Log out on this browser
        </button>
      </div>
    </main>
  `);

  $("#copyRef").onclick = () => {
    copy(
      $("#refLink").textContent
    );
  };

  $("#copyRecovery").onclick = () => {
    copy(user.recovery);
  };

  $("#logout").onclick = () => {
    user = null;

    localStorage.removeItem(
      "task_demo_v1"
    );

    landing();
  };
}


function copy(text) {
  if (navigator.clipboard) {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        toast("Copied.");
      })
      .catch(() => {
        toast(
          "Copy failed. Please copy manually."
        );
      });
  } else {
    toast(
      "Copy is not available in this browser."
    );
  }
}


function verification() {
  const date =
    today().replaceAll("-", "");

  let hash = 0;

  const source =
    `${user.username}|${user.points}|${date}|TASK-DEMO-SALT`;

  for (
    let index = 0;
    index < source.length;
    index++
  ) {
    hash =
      (
        hash * 31 +
        source.charCodeAt(index)
      ) >>> 0;
  }

  const sectionOne =
    hash
      .toString(16)
      .padStart(8, "0")
      .slice(0, 4)
      .toUpperCase();

  const sectionTwo =
    (hash >>> 8)
      .toString(16)
      .padStart(8, "0")
      .slice(0, 4)
      .toUpperCase();

  return `TASK-${sectionOne}-${sectionTwo}`;
}


function output() {
  shell(`
    <main class="content">
      ${head("Your Output")}

      <div class="card">
        <div class="brand">
          T<span>A</span>SK
        </div>

        <h2>
          @${user.username}
        </h2>

        <div class="muted">
          Total demo points
        </div>

        <div class="points">
          ${fmt(user.points)}
        </div>

        <div class="muted">
          DAILY VERIFICATION
        </div>

        <b>
          ${verification()}
        </b>

        <div class="notice">
          Frontend demo verification only.
        </div>
      </div>

      <div class="card">
        <h3>
          Last 7 days
        </h3>

        <div id="weekList"></div>
      </div>
    </main>
  `);
}


function drawOutput() {
  const list =
    document.getElementById(
      "weekList"
    );

  if (!list || !user) {
    return;
  }

  let html = "";

  for (
    let index = 6;
    index >= 0;
    index--
  ) {
    const date =
      new Date();

    date.setDate(
      date.getDate() - index
    );

    const dateKey =
      date
        .toISOString()
        .slice(0, 10);

    const day =
      date.toLocaleDateString(
        "en-NG",
        {
          weekday: "short"
        }
      );

    const points =
      user.history[dateKey] || 0;

    html += `
      <div class="row">
        <span>
          ${day}
        </span>

        <b>
          ${fmt(points)} pts
        </b>
      </div>
    `;
  }

  list.innerHTML = html;
}


render();

ad=function(){return ""};
setInterval(()=>{
document.querySelectorAll(".ad-slot").forEach(e=>e.remove());
let w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
let n;while(n=w.nextNode()){
let t=n.nodeValue||"";
if(t.includes("demo")||t.includes("Demo")||t.includes("MONETAG")||t.includes("UI concept")||t.includes("as a UI concept")){
let p=n.parentElement;if(p)p.style.display="none";
}
if(t.includes("Total demo points"))n.nodeValue=t.replace("Total demo points","Total points");
if(t.includes("DAILY VERIFICATION"))n.nodeValue=t.replace("DAILY VERIFICATION","DAILY SUMMARY");
}
},500);
