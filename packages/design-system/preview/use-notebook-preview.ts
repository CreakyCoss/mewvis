import { useState } from "react";
import type { Cover } from "./illustrations";

export type NotebookScene = "form" | "library" | "chat";

export type PreviewNote = {
  id: number;
  title: string;
  cover: Cover;
  kind: string;
  when: string;
  body: string[];
};

type Example = PreviewNote & { question: string; keywords: RegExp; reply: string };
const examples: [Example, ...Example[]] = [
  {
    id: 0,
    title: "松林湖环线徒步指南",
    cover: "pine",
    kind: "路线",
    when: "今天 09:42",
    question: "松林湖怎么走？",
    keywords: /路线|怎么走|徒步|环线|栈道/,
    reply: "从北岸出发，沿松林栈道走到白桦湾。环湖一圈约 6 公里，算上拍照和休息，留半天刚好。",
    body: [
      "从北岸的木桥开始，沿着靠水的一侧往东走。穿过松林后，第一处开阔的水面就是白桦湾。",
      "回程沿西岸小路绕行。全程约 6 公里，想慢慢拍照的话，留出半天正好。",
    ],
  },
  {
    id: 1,
    title: "西岸的日落机位",
    cover: "sunset",
    kind: "摄影",
    when: "昨天 18:30",
    question: "哪里看日落？",
    keywords: /落日|日落|夕阳|摄影|拍照|机位/,
    reply: "西岸栈道尽头有一处观景台。日落前半小时到，湖面上能看到整片金色的倒影。",
    body: [
      "顺着西岸栈道走到尽头，观景台旁有两棵松树。站在树影之间，远山和湖面会自然落在画面中央。",
      "日落前半小时光线最柔和。太阳落山后再等一会儿，可以拍到蓝紫色的天光。",
    ],
  },
  {
    id: 2,
    title: "两天一夜露营清单",
    cover: "camp",
    kind: "装备",
    when: "周一 20:16",
    question: "露营带什么？",
    keywords: /露营|装备|帐篷|带什么|过夜/,
    reply: "先把帐篷、睡袋、防潮垫和头灯装好。相机和备用电池放在外袋，傍晚到营地就能拍照。",
    body: [
      "睡眠装备放在背包底部。帐篷、地布和防潮垫分开收纳，搭营时会方便很多。",
      "头灯、备用电池和相机放在外袋。出发前再检查一次充电线和存储卡。",
    ],
  },
];

const initialDraft = {
  title: "清晨的湖畔摄影计划",
  body: "日出前到北岸木桥，拍下湖面上的薄雾。沿着松林栈道向东走，等第一束光照亮远山，再拍一张水中的倒影。",
  cover: "pine" as Cover,
  pinned: true,
};

/** One in-memory example can drive both sides of a theme comparison. */
export function useNotebookPreview(initialScene: NotebookScene = "form") {
  const [scene, setScene] = useState(initialScene);
  const [article, setArticle] = useState<PreviewNote | null>(null);
  const [notes, setNotes] = useState<PreviewNote[]>(examples);
  const [pins, setPins] = useState([1]);
  const [draft, setDraft] = useState(initialDraft);
  const [onlySaved, setOnlySaved] = useState(false);
  const [page, setPage] = useState(0);
  const [message, setMessage] = useState("周末想去松林湖，有推荐的路线吗？");
  const [input, setInput] = useState("");
  const source = examples.find((note) => note.keywords.test(message));

  function showScene(next: NotebookScene) {
    setArticle(null);
    setScene(next);
  }

  function showSaved(saved: boolean) {
    setPage(0);
    setOnlySaved(saved);
  }

  function togglePin(id: number) {
    setPins((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  function save() {
    const title = draft.title.trim();
    if (!title) return;
    const body = draft.body.trim().split(/\r?\n/).filter(Boolean);
    const note = { id: notes.length, title, cover: draft.cover, kind: "笔记", when: "刚刚", body };
    setNotes([note, ...notes]);
    if (draft.pinned) togglePin(note.id);
    setDraft({ ...initialDraft, title: "", body: "" });
    showSaved(false);
    showScene("library");
  }

  function cancel() {
    setDraft(initialDraft);
    showScene("library");
  }

  function ask(question: string) {
    if (!question.trim()) return;
    setInput("");
    setMessage(question.trim());
  }

  const results = onlySaved ? notes.filter((note) => pins.includes(note.id)) : notes;
  const pages = Math.ceil(results.length / 3);
  const current = Math.max(0, Math.min(page, pages - 1));

  return {
    scene,
    showScene,
    article,
    setArticle,
    draft,
    setDraft,
    save,
    cancel,
    notes,
    pins,
    togglePin,
    onlySaved,
    showSaved,
    page: current,
    pages,
    setPage,
    visible: results.slice(current * 3, current * 3 + 3),
    input,
    setInput,
    ask,
    message,
    reference: source ?? examples[0],
    reply: source?.reply ?? "这本手记收录了松林湖的徒步路线、日落机位和露营装备清单。可以从下面这篇开始读。",
    questions: examples.filter((note) => note !== (source ?? examples[0])).map((note) => note.question),
  };
}

export type NotebookModel = ReturnType<typeof useNotebookPreview>;
