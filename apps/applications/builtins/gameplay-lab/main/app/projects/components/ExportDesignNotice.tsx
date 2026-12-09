export function ExportDesignNotice({
  path,
  close,
}: {
  path: string;
  close(): void;
}) {
  return (
    <div className="notice-banner project-export-notice">
      <label className="form-field">
        <span role="status">方案已导出</span>
        <input aria-label="导出文件路径" readOnly value={path} />
      </label>
      <button className="text-button" onClick={close}>
        关闭
      </button>
    </div>
  );
}
