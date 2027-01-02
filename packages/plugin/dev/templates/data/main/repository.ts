import { getApplicationDataClient } from "@mewvis/plugin-sdk/data";

export type Task = { id: string; title: string; done: boolean };

const key = "tasks";
export const loadTasks = async (): Promise<Task[]> => {
  const value = await getApplicationDataClient().storage.getItem(key);
  if (value === null) return [];
  if (
    !Array.isArray(value) ||
    !value.every(
      (item) =>
        item &&
        typeof item.id === "string" &&
        typeof item.title === "string" &&
        typeof item.done === "boolean",
    )
  )
    throw new Error("清单格式异常，已保留原数据。");
  return value;
};

export const saveTasks = (tasks: Task[]) => getApplicationDataClient().storage.setItem(key, tasks);
