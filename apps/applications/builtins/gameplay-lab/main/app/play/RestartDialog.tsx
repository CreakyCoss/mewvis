import { Dialog } from "../ui/Dialog";

export function RestartDialog({
  restart,
  cancel,
  currentProject = false,
}: {
  restart: () => void;
  cancel: () => void;
  currentProject?: boolean;
}) {
  return (
    <Dialog
      title={currentProject ? "用当前设置重新试玩？" : "重新开始这一局？"}
      close={cancel}
    >
      <p>将清空本局进度、操作记录和复测对照。项目内容和编辑历史会保留。</p>
      <footer>
        <button onClick={cancel}>
          {currentProject ? "保留原局" : "返回本局"}
        </button>
        <button className="gs-primary" onClick={restart}>
          确认重开
        </button>
      </footer>
    </Dialog>
  );
}
