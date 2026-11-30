function showQuestion() {
  clearInterval(quizTimer);

  quizState.seconds = 15;

  const question = quizState.chosen[quizState.index];

  shell(
    `<main class="content">
      ${head("Quick Quiz", "tasks")}

      <div class="card">
        <div class="row">
          <span class="pill">QUESTION ${quizState.index + 1}/10</span>
          <span class="timer" id="qTimer">15s</span>
        </div>

        <div class="progress">
          <span style="width:${(quizState.index + 1) * 10}%"></span>
        </div>

        <p class="question">${question.q}</p>

        <div id="options">
          ${question._opts
            .map(
              (option, index) =>
                `<button class="option" data-opt="${index}">${String.fromCharCode(
                  65 + index
                )}. ${option.value}</button>`
            )
            .join("")}
        </div>

        <button class="primary" id="nextQ" disabled>
          Continue
        </button>
      </div>

      <p class="muted">
        A question is marked incorrect when its timer expires.
      </p>
    </main>`,
    false
  );

  let selected = null;
  let done = false;

  document.querySelectorAll("[data-opt]").forEach((button) => {
    button.onclick = () => {
      if (done) return;

      selected = Number(button.dataset.opt);

      document.querySelectorAll(".option").forEach((option) => {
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

    const originalQuestionIndex =
      (window.TASK_QUESTIONS || []).indexOf(question);

    if (
      originalQuestionIndex >= 0 &&
      !user.usedQuestions.includes(originalQuestionIndex)
    ) {
      user.usedQuestions.push(originalQuestionIndex);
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

    const timerElement = $("#qTimer");

    if (timerElement) {
      timerElement.textContent = quizState.seconds + "s";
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
    user.points = +(user.points + 2).toFixed(1);
    user.history[today()] = (user.history[today()] || 0) + 2;
    user.lastTaskAt = Date.now();
  }

  save();

  shell(
    `<main class="content">
      ${head("Quiz result", "tasks")}

      <div class="card" style="text-align:center;padding:28px">
        <div style="font-size:44px">
          ${won ? "🏆" : "📚"}
        </div>

        <h2 class="section-title">
          ${won ? "Well done!" : "Keep practising"}
        </h2>

        <div class="points" style="color:var(--deep)">
          ${score}/10
        </div>

        <p class="muted">
          ${
            won
              ? "You reached the passing score and earned 2 points."
              : "You need 7 correct answers to earn points."
          }
        </p>

        <button class="primary" id="quizDone">
          Continue
        </button>
      </div>
    </main>`,
    false
  );

  $("#quizDone").onclick = () => go("tasks");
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

  const pool = (window.TASK_PASSAGES || []).filter(
    (passage) => !user.claimedPassages.includes(passage.id)
  );

  if (!pool.length) {
    toast("You have completed the starter reading library.");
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
    `<main class="content">
      ${head("Read & Earn", "tasks")}

      <article class="card">
        <span class="pill">60 SECOND READING</span>

        <h2 class="section-title" style="margin-top:14px">
          ${passage.title}
        </h2>

        <p class="muted" style="font-size:14px;color:#405348">
          ${passage.body}
        </p>

        <div class="row">
          <span class="muted">Reading time remaining</span>
          <b class="timer" id="readTimer">60s</b>
        </div>

        <button class="primary" id="readContinue" disabled>
          Continue to questions
        </button>
      </article>
    </main>`,
    false
  );

  let seconds = 60;

  const timer = setInterval(() => {
    seconds--;

    const timerElement = $("#readTimer");

    if (timerElement) {
      timerElement.textContent = seconds + "s";
    }

    if (seconds <= 0) {
      clearInterval(timer);

      const continueButton = $("#readContinue");

      if (continueButton) {
        continueButton.disabled = false;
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
    const question = passage.questions[index];

    shell(
      `<main class="content">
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
              (option, optionIndex) =>
                `<button class="option" data-read="${optionIndex}">${String.fromCharCode(
                  65 + optionIndex
                )}. ${option}</button>`
            )
            .join("")}

          <button class="primary" id="readNext" disabled>
            Continue
          </button>
        </div>
      </main>`,
      false
    );

    let choice = null;

    document.querySelectorAll("[data-read]").forEach((button) => {
      button.onclick = () => {
        choice = Number(button.dataset.read);

        document.querySelectorAll(".option").forEach((option) => {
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

      if (!user.claimedPassages.includes(passage.id)) {
        user.claimedPassages.push(passage.id);
      }

      if (score === 3) {
        user.points = +(user.points + 1).toFixed(1);
        user.history[today()] = (user.history[t] || 0) + 1;
        user.lastTaskAt = Date.now();
      }

      save();

      shell(
        `<main class="content">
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

            <button class="primary" id="readDone">
              Continue
            </button>
          </div>
        </main>`,
        false
      );

      $("#readDone").onclick = () => go("tasks");
    };
  }

  show();
}


function vip() {
  resetDay();

  shell(
    `<main class="content">
      ${head("Bigger Gains", "tasks")}

      <div class="balance">
        <small>EXTRA ACTIVITY</small>

        <div class="points">
          VIP Zone
        </div>

        <div class="balance-foot">
          <span>Up to 2 activities daily</span>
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
          Complete a short learning reflection to collect a demo point.
          Limit: 2 per day.
        </p>

        <button
          class="primary"
          id="vipClaim"
          ${user.daily.big >= 2 ? "disabled" : ""}
        >
          Complete activity · +1 point
        </button>
      </div>

      <div class="notice">
        VIP activities are demo interactions.
        No purchase, deposit or payment is required.
      </div>
    </main>`
  );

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

    addPoints(1, "Bigger Gains activity");
  };
}


function profile() {
  const referralLink =
    location.origin +
    location.pathname +
    encodeURIComponent("@" + user.referral);

  shell(
    `<main class="content">
      ${head("Profile")}

      <div class="card">
        <div class="row">
          <div>
            <div class="muted">
              YOUR USERNAME
            </div>

            <h2 style="font:700 21px Poppins;margin:4px 0">
              @${user.username}
            </h2>
          </div>

          <span class="pill">
            Verified locally
          </span>
        </div>

        <p class="muted">
          Username is fixed for this browser profile.
        </p>
      </div>

      <div class="card">
        <div class="muted">
          TOTAL POINTS
        </div>

        <div class="points" style="color:var(--deep)">
          ${fmt(user.points)}
        </div>
      </div>

      <div class="card">
        <h3 class="section-title">
          Your referral link
        </h3>

        <div class="code-box" id="refLink">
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
          Referral rewards are shown as a UI concept only.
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
    </main>`
  );

  $("#copyRef").onclick = () => {
    copy($("#refLink").textContent);
  };

  $("#copyRecovery").onclick = () => {
    copy(user.recovery);
  };

  $("#logout").onclick = () => {
    user = null;
    localStorage.removeItem("task_demo_v1");
    landing();
  };
}


function copy(text) {
  if (navigator.clipboard) {
    navigator.clipboard
      .writeText(text)
      .then(() => toast("Copied."))
      .catch(() => toast("Copy failed. Please copy manually."));
  } else {
    toast("Copy is not available in this browser.");
  }
}


function verification() {
  const date = today().replaceAll("-", "");

  let hash = 0;

  const source =
    `${user.username}|${user.points}|${date}|TASK-DEMO-SALT`;

  for (let index = 0; index < source.length; index++) {
    hash =
      (
        hash * 31 +
        source.charCodeAt(index)
      ) >>> 0;
  }

  const sectionOne =
    hash.toString(16).padStart(8, "0").slice(0, 4).toUpperCase();

  const sectionTwo =
    (hash >>> 8)
      .toString(16)
      .padStart(8, "0")
      .slice(0, 4)
      .toUpperCase();

  return `TASK-${sectionOne}-${sectionTwo}`;
}


function output() {
  shell(
    `<main class="content">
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
        <h3>Last 7 days</h3>
        <div id="weekList"></div>
      </div>
    </main>`
  );
}


function drawOutput() {
  const list = document.getElementById("weekList");

  if (!list || !user) {
    return;
  }

  let html = "";

  for (let index = 6; index >= 0; index--) {
    const date = new Date();

    date.setDate(
      date.getDate() - index
    );

    const dateKey =
      date.toISOString().slice(0, 10);

    const day =
      date.toLocaleDateString("en-NG", {
        weekday: "short"
      });

    const points =
      user.history[dateKey] || 0;

    html +=
      `<div class="row">
        <span>${day}</span>
        <b>${fmt(points)} pts</b>
      </div>`;
  }

  list.innerHTML = html;
}


render();
      
