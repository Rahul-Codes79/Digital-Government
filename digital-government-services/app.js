(() => {
  const config = window.GOOGLE_FORM_CONFIG;
  if (!config || !Array.isArray(config.questions)) {
    console.error("GOOGLE_FORM_CONFIG is missing or invalid.");
    return;
  }

  const STORAGE_KEY = "dgs_google_form_draft_v1";
  const PAGE_SIZE = 5;
  const OPTION_KEYS = ["A", "B", "C", "D", "E", "F"];

  const state = {
    answers: loadDraft(),
    mode: "all", // "all" | "step"
    page: 0,
    isSubmitting: false,
    hasAttemptedSubmit: false,
    lastSubmittedAnswers: null,
  };

  // DOM References
  const siteHeader = document.getElementById("site-header");
  const navProgressBadge = document.getElementById("nav-progress-badge");
  const externalFormLink = document.getElementById("external-form-link");
  const formMainDesc = document.getElementById("form-main-desc");
  const modeAllBtn = document.getElementById("mode-all-btn");
  const modeStepBtn = document.getElementById("mode-step-btn");
  const progressCount = document.getElementById("progress-count");
  const progressPercent = document.getElementById("progress-percent");
  const progressBarTrack = document.getElementById("progress-bar-track");
  const progressFill = document.getElementById("progress-fill");
  const questionDots = document.getElementById("question-dots");
  const validationBanner = document.getElementById("validation-banner");
  const validationDetail = document.getElementById("validation-detail");
  const jumpMissingBtn = document.getElementById("jump-missing-btn");
  const quizForm = document.getElementById("quiz-form");
  const questionsStack = document.getElementById("questions-stack");
  const paginationBar = document.getElementById("pagination-bar");
  const prevPageBtn = document.getElementById("prev-page-btn");
  const nextPageBtn = document.getElementById("next-page-btn");
  const pageIndicator = document.getElementById("page-indicator");
  const clearFormBtn = document.getElementById("clear-form-btn");
  const submitBtn = document.getElementById("submit-btn");
  const submitStatusTitle = document.getElementById("submit-status-title");
  const submitStatusSub = document.getElementById("submit-status-sub");
  const errorBanner = document.getElementById("error-banner");
  const errorMessage = document.getElementById("error-message");
  const retrySubmitBtn = document.getElementById("retry-submit-btn");
  const successCard = document.getElementById("success-card");
  const successMessage = document.getElementById("success-message");
  const submittedTime = document.getElementById("submitted-time");
  const confettiBurst = document.getElementById("confetti-burst");
  const submitAnotherBtn = document.getElementById("submit-another-btn");
  const toggleReceiptBtn = document.getElementById("toggle-receipt-btn");
  const receiptPanel = document.getElementById("receipt-panel");
  const receiptList = document.getElementById("receipt-list");
  const progressDock = document.getElementById("progress-dock");

  function loadDraft() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveDraft() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.answers));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  function clearDraft() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  function initMetadata() {
    if (externalFormLink && config.formUrl) {
      externalFormLink.href = config.formUrl;
    }
    if (formMainDesc && config.description) {
      formMainDesc.innerHTML = config.description
        .split("\n")
        .map((line) => escapeHtml(line))
        .join("<br />");
    }
    if (successMessage && config.confirmationMessage) {
      successMessage.textContent = config.confirmationMessage;
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderDots() {
    const frag = document.createDocumentFragment();
    config.questions.forEach((q, index) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "q-dot";
      dot.textContent = String(index + 1);
      dot.dataset.index = String(index);
      dot.setAttribute("aria-label", `Jump to question ${index + 1}`);
      dot.addEventListener("click", () => jumpToQuestion(index));
      frag.appendChild(dot);
    });
    questionDots.replaceChildren(frag);
  }

  function renderQuestions() {
    const frag = document.createDocumentFragment();

    config.questions.forEach((q, qIndex) => {
      const card = document.createElement("article");
      card.className = "question-card reveal-up";
      card.id = `question-card-${qIndex}`;
      card.dataset.index = String(qIndex);
      card.style.setProperty("--delay", `${Math.min(qIndex % 5, 4) * 45}ms`);

      const header = document.createElement("div");
      header.className = "question-header";

      const title = document.createElement("h3");
      title.className = "question-title";
      title.id = `question-title-${qIndex}`;
      title.appendChild(document.createTextNode(q.title));

      if (q.required) {
        const star = document.createElement("span");
        star.className = "req-star";
        star.textContent = " *";
        star.setAttribute("aria-hidden", "true");
        title.appendChild(star);
      }

      const badge = document.createElement("span");
      badge.className = "question-badge";
      badge.id = `question-badge-${qIndex}`;
      badge.textContent = "1 mark";

      header.append(title, badge);

      const optionsGrid = document.createElement("div");
      optionsGrid.className = "options-grid";
      optionsGrid.setAttribute("role", "radiogroup");
      optionsGrid.setAttribute("aria-labelledby", title.id);

      q.options.forEach((optText, optIndex) => {
        const label = document.createElement("label");
        label.className = "option-label";

        const input = document.createElement("input");
        input.type = "radio";
        input.className = "option-input";
        input.name = q.entryId;
        input.value = optText;
        input.required = Boolean(q.required);

        if (state.answers[q.entryId] === optText) {
          input.checked = true;
          label.classList.add("is-selected");
        }

        input.addEventListener("change", () => {
          handleAnswerSelect(qIndex, q.entryId, optText, optionsGrid);
        });

        const radioUi = document.createElement("span");
        radioUi.className = "option-radio-ui";
        radioUi.setAttribute("aria-hidden", "true");

        const keyBadge = document.createElement("span");
        keyBadge.className = "option-key";
        keyBadge.textContent = OPTION_KEYS[optIndex] || String(optIndex + 1);
        keyBadge.setAttribute("aria-hidden", "true");

        const textSpan = document.createElement("span");
        textSpan.className = "option-text";
        textSpan.textContent = optText;

        label.append(input, radioUi, keyBadge, textSpan);
        optionsGrid.appendChild(label);
      });

      card.append(header, optionsGrid);
      frag.appendChild(card);
    });

    questionsStack.replaceChildren(frag);
    applyViewMode();
    updateProgressUI();
    observeReveals();
  }

  function handleAnswerSelect(qIndex, entryId, value, optionsGrid) {
    state.answers[entryId] = value;
    saveDraft();

    const labels = optionsGrid.querySelectorAll(".option-label");
    labels.forEach((lbl) => {
      const radio = lbl.querySelector("input[type='radio']");
      lbl.classList.toggle("is-selected", Boolean(radio && radio.checked));
    });

    const card = document.getElementById(`question-card-${qIndex}`);
    if (card) {
      card.classList.remove("is-missing");
    }

    updateProgressUI();

    if (state.hasAttemptedSubmit) {
      const missing = getMissingIndices();
      if (missing.length === 0) {
        validationBanner.hidden = true;
      } else {
        validationDetail.textContent = `${missing.length} required ${missing.length === 1 ? "question" : "questions"} remaining before submission.`;
      }
    }
  }

  function getMissingIndices() {
    const missing = [];
    config.questions.forEach((q, idx) => {
      if (q.required && !state.answers[q.entryId]) {
        missing.push(idx);
      }
    });
    return missing;
  }

  function updateProgressUI() {
    const total = config.questions.length;
    let answered = 0;

    config.questions.forEach((q, idx) => {
      const isAnswered = Boolean(state.answers[q.entryId]);
      if (isAnswered) answered += 1;

      const card = document.getElementById(`question-card-${idx}`);
      const badge = document.getElementById(`question-badge-${idx}`);
      if (card) {
        card.classList.toggle("is-answered", isAnswered);
      }
      if (badge) {
        badge.textContent = isAnswered ? "Answered" : "1 mark";
      }

      const dot = questionDots.children[idx];
      if (dot) {
        dot.classList.toggle("is-answered", isAnswered);
        dot.classList.toggle(
          "is-missing",
          state.hasAttemptedSubmit && q.required && !isAnswered
        );
      }
    });

    const pct = Math.round((answered / total) * 100);
    progressCount.textContent = `${answered} of ${total} answered`;
    progressPercent.textContent = `${pct}%`;
    progressFill.style.width = `${pct}%`;
    progressBarTrack.setAttribute("aria-valuenow", String(answered));
    navProgressBadge.textContent = `${answered}/${total}`;

    if (answered === total) {
      submitStatusTitle.textContent = "All 25 Questions Completed";
      submitStatusSub.textContent =
        "Click Submit Responses to send your quiz directly to the connected Google Form.";
    } else {
      submitStatusTitle.textContent = `Ready to Submit? (${total - answered} remaining)`;
      submitStatusSub.textContent =
        "Your answers will be securely sent directly to the connected Google Form responses sheet.";
    }
  }

  function applyViewMode() {
    const totalPages = Math.ceil(config.questions.length / PAGE_SIZE);
    if (state.page >= totalPages) state.page = totalPages - 1;
    if (state.page < 0) state.page = 0;

    const start = state.page * PAGE_SIZE;
    const end = start + PAGE_SIZE;

    Array.from(questionsStack.children).forEach((card, idx) => {
      if (state.mode === "all") {
        card.style.display = "";
      } else {
        card.style.display = idx >= start && idx < end ? "" : "none";
      }
    });

    modeAllBtn.classList.toggle("is-active", state.mode === "all");
    modeStepBtn.classList.toggle("is-active", state.mode === "step");
    paginationBar.hidden = state.mode === "all";

    if (state.mode === "step") {
      pageIndicator.textContent = `Page ${state.page + 1} of ${totalPages} (Q${start + 1}–Q${Math.min(end, config.questions.length)})`;
      prevPageBtn.disabled = state.page === 0;
      nextPageBtn.disabled = state.page === totalPages - 1;
    }
  }

  function jumpToQuestion(index) {
    if (state.mode === "step") {
      state.page = Math.floor(index / PAGE_SIZE);
      applyViewMode();
    }
    const card = document.getElementById(`question-card-${index}`);
    if (!card) return;
    const offset = (progressDock ? progressDock.offsetHeight : 100) + 100;
    const y = card.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  }

  function buildGoogleFormPayload() {
    const params = new URLSearchParams();
    config.questions.forEach((q) => {
      const val = state.answers[q.entryId];
      if (val !== undefined && val !== null) {
        params.append(q.entryId, val);
      }
    });

    const hidden = config.hiddenFields || {};
    params.append("fvv", hidden.fvv || "1");
    params.append("pageHistory", hidden.pageHistory || "0");
    if (hidden.fbzx) {
      params.append("fbzx", hidden.fbzx);
    }
    params.append("submissionTimestamp", hidden.submissionTimestamp || "-1");
    return params;
  }

  async function submitToGoogleForm() {
    if (state.isSubmitting) return;

    state.hasAttemptedSubmit = true;
    errorBanner.hidden = true;

    const missing = getMissingIndices();
    if (missing.length > 0) {
      missing.forEach((idx) => {
        const card = document.getElementById(`question-card-${idx}`);
        if (card) {
          card.classList.remove("is-missing");
          void card.offsetWidth; // trigger reflow for shake replay
          card.classList.add("is-missing");
        }
      });
      updateProgressUI();
      validationDetail.textContent = `${missing.length} required ${missing.length === 1 ? "question" : "questions"} remaining (starts at Question ${missing[0] + 1}).`;
      validationBanner.hidden = false;
      jumpToQuestion(missing[0]);
      return;
    }

    validationBanner.hidden = true;
    state.isSubmitting = true;
    submitBtn.classList.add("is-loading");
    submitBtn.disabled = true;
    submitBtn.querySelector(".btn-label").textContent = "Submitting to Google Form...";

    try {
      const payload = buildGoogleFormPayload();
      await fetch(config.formAction, {
        method: "POST",
        mode: "no-cors",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        },
        body: payload.toString(),
      });

      state.lastSubmittedAnswers = { ...state.answers };
      clearDraft();
      showSuccessState();
    } catch (err) {
      console.error("Google Form submission error:", err);
      errorMessage.textContent =
        "Network request could not reach Google Forms. Please check your internet connection and retry.";
      errorBanner.hidden = false;
    } finally {
      state.isSubmitting = false;
      submitBtn.classList.remove("is-loading");
      submitBtn.disabled = false;
      submitBtn.querySelector(".btn-label").textContent = "Submit Responses";
    }
  }

  function showSuccessState() {
    quizForm.hidden = true;
    progressDock.hidden = true;
    validationBanner.hidden = true;
    errorBanner.hidden = true;
    successCard.hidden = false;

    const now = new Date();
    submittedTime.textContent = now.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    renderReceipt();
    spawnConfetti();

    const y = successCard.getBoundingClientRect().top + window.scrollY - 110;
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  }

  function renderReceipt() {
    const answers = state.lastSubmittedAnswers || {};
    const frag = document.createDocumentFragment();
    config.questions.forEach((q) => {
      const item = document.createElement("div");
      item.className = "receipt-item";

      const qSpan = document.createElement("span");
      qSpan.className = "receipt-q";
      qSpan.textContent = q.title;

      const aSpan = document.createElement("span");
      aSpan.className = "receipt-a";
      aSpan.textContent = answers[q.entryId] || "—";

      item.append(qSpan, aSpan);
      frag.appendChild(item);
    });
    receiptList.replaceChildren(frag);
  }

  function spawnConfetti() {
    confettiBurst.replaceChildren();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const colors = ["#1D4ED8", "#0EA5E9", "#059669", "#F59E0B", "#6366F1"];
    for (let i = 0; i < 28; i += 1) {
      const piece = document.createElement("span");
      piece.className = "confetti-piece";
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.backgroundColor = colors[i % colors.length];
      piece.style.animationDelay = `${Math.random() * 450}ms`;
      piece.style.transform = `rotate(${Math.random() * 180}deg)`;
      confettiBurst.appendChild(piece);
    }
  }

  function resetFormAll() {
    state.answers = {};
    state.hasAttemptedSubmit = false;
    state.page = 0;
    clearDraft();

    quizForm.reset();
    validationBanner.hidden = true;
    errorBanner.hidden = true;
    successCard.hidden = true;
    receiptPanel.hidden = true;
    toggleReceiptBtn.textContent = "View My Submitted Answers";
    quizForm.hidden = false;
    progressDock.hidden = false;

    renderQuestions();
    const y = document.getElementById("assessment").getBoundingClientRect().top + window.scrollY - 90;
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  }

  function observeReveals() {
    const items = document.querySelectorAll(".reveal-up:not(.is-visible)");
    if (!("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -30px 0px" }
    );

    items.forEach((el) => observer.observe(el));
  }

  // Event Listeners
  window.addEventListener(
    "scroll",
    () => {
      siteHeader.classList.toggle("is-scrolled", window.scrollY > 12);
    },
    { passive: true }
  );

  modeAllBtn.addEventListener("click", () => {
    state.mode = "all";
    applyViewMode();
  });

  modeStepBtn.addEventListener("click", () => {
    state.mode = "step";
    applyViewMode();
  });

  prevPageBtn.addEventListener("click", () => {
    if (state.page > 0) {
      state.page -= 1;
      applyViewMode();
      jumpToQuestion(state.page * PAGE_SIZE);
    }
  });

  nextPageBtn.addEventListener("click", () => {
    const totalPages = Math.ceil(config.questions.length / PAGE_SIZE);
    if (state.page < totalPages - 1) {
      state.page += 1;
      applyViewMode();
      jumpToQuestion(state.page * PAGE_SIZE);
    }
  });

  jumpMissingBtn.addEventListener("click", () => {
    const missing = getMissingIndices();
    if (missing.length > 0) jumpToQuestion(missing[0]);
  });

  clearFormBtn.addEventListener("click", () => {
    resetFormAll();
  });

  quizForm.addEventListener("submit", (e) => {
    e.preventDefault();
    submitToGoogleForm();
  });

  retrySubmitBtn.addEventListener("click", () => {
    submitToGoogleForm();
  });

  submitAnotherBtn.addEventListener("click", () => {
    resetFormAll();
  });

  toggleReceiptBtn.addEventListener("click", () => {
    const willOpen = receiptPanel.hidden;
    receiptPanel.hidden = !willOpen;
    toggleReceiptBtn.textContent = willOpen
      ? "Hide Submitted Answers"
      : "View My Submitted Answers";
  });

  // Expose helper for automated verification without modifying DOM state
  window.__DGS_FORM_DEBUG__ = {
    buildGoogleFormPayload,
    getConfig: () => config,
  };

  // Initialize
  initMetadata();
  renderDots();
  renderQuestions();
})();
