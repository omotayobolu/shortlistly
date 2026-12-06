import { useRef, useState } from "react";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type CvDropzoneProps = {
  files: File[];
  onChange: (files: File[]) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
};

function fileKey(file: File): string {
  return `${file.name}-${file.size}-${file.lastModified}`;
}

export default function CvDropzone({ files, onChange, disabled, invalid, describedBy }: CvDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const addFiles = (list: FileList | File[]) => {
    const incoming = Array.from(list);
    const seen = new Set(files.map(fileKey));
    const next = [...files];
    for (const file of incoming) {
      const key = fileKey(file);
      if (seen.has(key)) continue;
      seen.add(key);
      next.push(file);
    }
    onChange(next);
  };

  return (
    <div>
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!disabled) addFiles(event.dataTransfer.files);
        }}
        className={cn(
          "h-auto w-full flex-col gap-1 rounded-2xl border-2 border-dashed bg-card px-6 py-10 whitespace-normal hover:bg-muted",
          dragging && "border-purple bg-purple/5",
          invalid && "border-destructive ring-2 ring-destructive/20"
        )}
      >
        <p className="text-h4 text-foreground">Drop CVs here, or click to choose</p>
        <p className="text-body-sm mt-1 font-normal text-muted-foreground">
          PDF/DOCX or zip file
        </p>
      </Button>
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        multiple
        accept=".pdf,.docx,.zip,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/zip"
        onChange={(event) => {
          if (event.target.files) addFiles(event.target.files);
          event.target.value = "";
        }}
      />
      {files.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {files.map((file) => (
            <li
              key={fileKey(file)}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2"
            >
              <span className="flex min-w-0 items-center gap-2 text-body-sm text-foreground">
                <FileText className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{file.name}</span>
              </span>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => onChange(files.filter((item) => fileKey(item) !== fileKey(file)))}
                disabled={disabled}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
