import { useState } from "react";
import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";

export function FormElementsPage() {
  const [toggleA, setToggleA] = useState(true);
  const [toggleB, setToggleB] = useState(false);
  const [radio, setRadio] = useState("rtmp");

  return (
    <div className="space-y-6">
      <PageBreadcrumb title="Form Elements" />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ComponentCard title="Default Inputs">
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">Input</label>
              <input
                type="text"
                placeholder="Default input"
                className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-4 text-sm dark:border-gray-700"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">Select Input</label>
              <select className="h-11 w-full rounded-lg border border-gray-300 bg-white px-4 text-sm dark:border-gray-700 dark:bg-gray-900">
                <option>HLS (.m3u8)</option>
                <option>HTTP-FLV (.flv)</option>
                <option>RTMP</option>
                <option>SRT</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">Textarea</label>
              <textarea
                rows={4}
                placeholder="Enter description..."
                className="w-full rounded-lg border border-gray-300 bg-transparent p-3 text-sm dark:border-gray-700"
              />
            </div>
          </div>
        </ComponentCard>

        <ComponentCard title="States, Toggles & Choices">
          <div className="space-y-5">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">Success State</label>
              <input
                type="text"
                defaultValue="rtmp://a.rtmp.youtube.com/live2/"
                className="h-11 w-full rounded-lg border border-success-500 bg-transparent px-4 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">Error State</label>
              <input
                type="text"
                defaultValue="invalid-url"
                className="h-11 w-full rounded-lg border border-error-500 bg-transparent px-4 text-sm"
              />
            </div>
            <div className="flex flex-wrap gap-6 pt-2">
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={toggleA}
                  onChange={(e) => setToggleA(e.target.checked)}
                  className="rounded border-gray-300 text-brand-500"
                />
                Passthrough Mode
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={toggleB}
                  onChange={(e) => setToggleB(e.target.checked)}
                  className="rounded border-gray-300 text-brand-500"
                />
                Loopback Mirror
              </label>
            </div>
            <div className="flex flex-wrap gap-6">
              {["rtmp", "hls", "srt"].map((opt) => (
                <label key={opt} className="flex cursor-pointer items-center gap-2 text-sm uppercase">
                  <input
                    type="radio"
                    name="proto"
                    checked={radio === opt}
                    onChange={() => setRadio(opt)}
                    className="text-brand-500"
                  />
                  {opt}
                </label>
              ))}
            </div>
          </div>
        </ComponentCard>
      </div>
    </div>
  );
}
