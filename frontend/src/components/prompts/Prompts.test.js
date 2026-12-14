import { createApp, nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { state, getters, mutations, resourcesApi, notify } = vi.hoisted(() => {
  const storeState = {
    prompts: [],
    user: { promptRightCloseButton: false },
    req: { path: "/Example", source: "data", items: [] },
    shareInfo: null,
    pendingHighlight: null,
  };
  const storeGetters = {
    currentPrompt: () => storeState.prompts.at(-1) ?? null,
    currentPromptName: () => storeState.prompts.at(-1)?.name ?? "",
    isFiles: () => true,
    isListing: () => true,
    isShare: () => false,
    isMobile: () => false,
  };
  const storeMutations = {
    closeTopPrompt: vi.fn((id) => {
      if (id === undefined) {
        storeState.prompts.pop();
      } else {
        storeState.prompts = storeState.prompts.filter((prompt) => prompt.id !== id);
      }
    }),
    setReload: vi.fn(),
    showPrompt: vi.fn(),
  };
  const api = { post: vi.fn() };
  const notification = { showSuccess: vi.fn(), showError: vi.fn() };
  return {
    state: storeState,
    getters: storeGetters,
    mutations: storeMutations,
    resourcesApi: api,
    notify: notification,
  };
});

vi.mock("@/store", () => ({ state, getters, mutations }));
vi.mock("@/api/index.js", () => ({ resourcesApi }));
vi.mock("@/notify/index.ts", () => ({ notify }));

import Prompts from "./Prompts.vue";

let app;
let root;

async function mountPrompts(name) {
  state.prompts = [{ id: 1, name, props: {} }];
  root = document.createElement("div");
  document.body.append(root);
  app = createApp(Prompts);
  app.config.globalProperties.$t = (key) => key;
  app.directive("focus", { mounted: (el) => el.focus() });
  app.mount(root);
  await nextTick();
}

function promptInput(label) {
  return document.body.querySelector(`input[aria-label="${label}"]`);
}

function enterKey(type) {
  return new KeyboardEvent(type, { key: "Enter", bubbles: true, cancelable: true });
}

function keydownEvent(target) {
  return {
    key: "Enter",
    repeat: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    defaultPrevented: false,
    target,
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
  };
}

describe("prompt Return handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.prompts = [];
    resourcesApi.post.mockImplementation(() => new Promise(() => {}));
  });

  afterEach(() => {
    app?.unmount();
    app = undefined;
    root?.remove();
    root = undefined;
  });

  it.each([
    ["NewDir", "New Folder Name", "Example"],
    ["NewFile", "FileName Field", "Example.txt"],
  ])("sends one %s create request when Return is pressed in the name field", async (name, label, value) => {
    await mountPrompts(name);
    const input = promptInput(label);
    expect(input).not.toBeNull();
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();

    input.dispatchEvent(enterKey("keydown"));
    input.dispatchEvent(enterKey("keyup"));
    input.dispatchEvent(enterKey("keydown"));
    input.dispatchEvent(enterKey("keyup"));
    await nextTick();

    expect(resourcesApi.post).toHaveBeenCalledTimes(1);
  });

  it("leaves Return in editable fields to the prompt and keeps it for other controls", () => {
    state.prompts = [{ id: 1, name: "NewDir", props: {} }];
    const primary = { click: vi.fn() };
    const context = {
      prompts: state.prompts,
      isBlocked: () => false,
      isEditableTarget: Prompts.methods.isEditableTarget,
      findPrimaryActionButton: vi.fn(() => primary),
      closeTopPrompt: vi.fn(),
    };
    const contentEditable = document.createElement("div");
    Object.defineProperty(contentEditable, "isContentEditable", { value: true });
    const editableTargets = [
      document.createElement("input"),
      document.createElement("textarea"),
      document.createElement("select"),
      contentEditable,
    ];

    for (const target of editableTargets) {
      const event = keydownEvent(target);
      Prompts.methods.onDocumentKeydown.call(context, event);
      expect(event.preventDefault).not.toHaveBeenCalled();
    }
    expect(primary.click).not.toHaveBeenCalled();

    const event = keydownEvent(document.createElement("button"));
    Prompts.methods.onDocumentKeydown.call(context, event);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(primary.click).toHaveBeenCalledOnce();
  });
});
