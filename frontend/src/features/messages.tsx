import { X, FileText, Send, Paperclip } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router";
import { Button } from "@/components/ui/button";

const Messages = () => {
  const { userId } = useParams();
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col items-stretch gap-4 px-4 py-6 md:min-h-screen lg:flex-row lg:px-6 lg:py-10">
      <div className="flex w-full lg:w-[32%]">
        <div className="min-h-48 w-full overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-sm lg:min-h-[calc(100vh-5rem)] lg:p-8">
          <h2 className="text-h3">Messages</h2>
          <p className="mt-6 text-muted-foreground">No conversations yet.</p>
        </div>
      </div>
      <div className="flex w-full flex-1 lg:w-[68%]">
        {userId ? (
          <div className="relative min-h-[70vh] flex-1 overflow-y-auto rounded-2xl border border-border bg-card px-4 pt-6 pb-36 shadow-sm sm:px-8">
            <p className="text-sm text-muted-foreground text-center">
              No messages yet.
            </p>

            <div className="absolute bottom-10 left-6 right-6 p-2.5 border border-border bg-muted rounded-3xl">
              <div className="">
                {selectedFiles.length > 0 && (
                  <ul className="flex flex-row items-center flex-wrap gap-2">
                    {selectedFiles.map((file, index) => (
                      <li
                        key={index}
                        className="relative flex items-center gap-2 rounded-lg border border-border bg-card px-3 pt-6 pb-2 text-body-sm text-foreground"
                      >
                        <FileText className="size-4 shrink-0 text-muted-foreground" />
                        <span className="truncate">{file.name}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="absolute top-0.5 right-0.5 size-7"
                          aria-label={`Remove ${file.name}`}
                          onClick={() => {
                            const updatedFiles = selectedFiles.filter(
                              (_, i) => i !== index,
                            );
                            setSelectedFiles(updatedFiles);
                          }}
                        >
                          <X />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex items-center gap-2 w-full">
                <label htmlFor="attach-file" className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-background">
                  <Paperclip className="size-5" />
                  <input
                    type="file"
                    id="attach-file"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      setSelectedFiles(files);
                    }}
                  />
                </label>
                <input
                  type="text"
                  className="flex-1 bg-transparent outline-none text-base text-foreground placeholder:text-muted-foreground"
                  placeholder="Type a message..."
                />
                <Button type="button" variant="primary" size="icon" className="rounded-full" aria-label="Send message">
                  <Send />
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex min-h-[40vh] w-full flex-1 flex-col items-center justify-center gap-6 rounded-2xl border border-border bg-card p-6 shadow-sm lg:min-h-[calc(100vh-5rem)]">
            <div className="rounded-2xl border border-border bg-muted px-6 py-3">
              <h3 className="text-h4 text-foreground">
                Select a chat to start messaging
              </h3>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Messages;
