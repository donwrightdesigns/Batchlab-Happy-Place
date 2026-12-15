import React, { useState } from "react";
import { Skill } from "../types";
import {
  Sparkles,
  Play,
  Plus,
  BookOpen,
  Clock,
  Layers,
  ArrowRight,
  Search,
  CheckCircle2,
  FileCode,
  Zap,
  Tag
} from "lucide-react";

interface SkillsLibraryProps {
  skills: Skill[];
  onApplySkill: (skill: Skill) => void;
  onSaveCurrentAsSkill?: () => void;
  canSaveCurrent: boolean;
}

export default function SkillsLibrary({
  skills,
  onApplySkill,
  onSaveCurrentAsSkill,
  canSaveCurrent
}: SkillsLibraryProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(skills[0]?.id || null);

  const filteredSkills = skills.filter(
    (skill) =>
      skill.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      skill.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const selectedSkill = skills.find((s) => s.id === selectedSkillId) || filteredSkills[0];

  return (
    <div className="flex flex-col h-full space-y-4" id="skills-library-container">
      {/* Top Header & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0" id="skills-library-header">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search workflow skills..."
              className="bg-neutral-900 text-xs font-mono text-neutral-200 border border-neutral-800 rounded-lg pl-8 pr-3 py-1.5 focus:border-emerald-500 outline-none w-52 sm:w-64"
            />
          </div>
          <span className="text-xs font-mono text-neutral-500">
            {filteredSkills.length} Reusable Pipelines
          </span>
        </div>

        {canSaveCurrent && onSaveCurrentAsSkill && (
          <button
            onClick={onSaveCurrentAsSkill}
            className="px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs rounded-lg transition-colors flex items-center gap-1.5 font-semibold font-mono"
            id="btn-save-workflow"
          >
            <Plus className="w-3.5 h-3.5" />
            Save Active Pipeline as Skill
          </button>
        )}
      </div>

      {/* Main Content Area: Split List and Inspector */}
      <div className="flex-1 flex gap-4 min-h-0 overflow-hidden">
        {/* Left: Skills List */}
        <div className="w-1/2 overflow-y-auto space-y-2.5 pr-2" id="skills-list">
          {filteredSkills.length === 0 ? (
            <div
              className="h-full flex flex-col items-center justify-center text-center p-6 border border-dashed border-neutral-800/80 rounded-xl bg-neutral-950/20"
              id="empty-skills"
            >
              <BookOpen className="w-10 h-10 text-neutral-700 mb-2" />
              <p className="text-xs text-neutral-400 font-medium font-mono">No matching skills found.</p>
              <p className="text-[10px] text-neutral-600 mt-1">
                Ask Gemini Omni Flash chat to plan a pipeline, then save it as a reusable Skill!
              </p>
            </div>
          ) : (
            filteredSkills.map((skill) => {
              const isSelected = selectedSkill?.id === skill.id;

              return (
                <div
                  key={skill.id}
                  onClick={() => setSelectedSkillId(skill.id)}
                  className={`p-3.5 border rounded-xl transition-all cursor-pointer flex flex-col gap-2 ${
                    isSelected
                      ? "bg-emerald-950/20 border-emerald-500/60 shadow-md shadow-emerald-950/30"
                      : "bg-neutral-900 border-neutral-800 hover:border-neutral-700 hover:bg-neutral-850"
                  }`}
                  id={`skill-card-${skill.id}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0 mt-0.5">
                        <Sparkles className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <h3 className="text-xs font-bold text-neutral-200 flex items-center gap-1.5 font-mono">
                          {skill.name}
                        </h3>
                        <p className="text-[11px] text-neutral-400 mt-1 leading-relaxed line-clamp-2">
                          {skill.description}
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onApplySkill(skill);
                      }}
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-bold font-mono transition-all flex items-center gap-1 shadow-sm shrink-0"
                      title="Apply Pipeline to Active Plan"
                    >
                      <Play className="w-2.5 h-2.5 fill-current" />
                      Apply
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-neutral-800/80 text-[10px] font-mono text-neutral-500">
                    <span className="flex items-center gap-1">
                      <Layers className="w-3 h-3 text-cyan-400" />
                      {skill.steps.length} Sequenced Steps
                    </span>
                    <span className="text-emerald-400 font-semibold flex items-center gap-1">
                      Inspect & Run <ArrowRight className="w-2.5 h-2.5" />
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right: Selected Skill Detail Inspector */}
        <div className="w-1/2 bg-neutral-950 border border-neutral-800/80 rounded-xl p-4 flex flex-col overflow-hidden">
          {selectedSkill ? (
            <div className="flex flex-col h-full space-y-4">
              <div className="border-b border-neutral-800 pb-3 flex items-start justify-between gap-3 shrink-0">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-400 text-[9px] rounded font-mono font-bold uppercase border border-emerald-500/20">
                      Preset Macro
                    </span>
                    <span className="text-[10px] text-neutral-500 font-mono">
                      {selectedSkill.steps.length} Steps
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-neutral-100 font-mono mt-1">
                    {selectedSkill.name}
                  </h3>
                  <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                    {selectedSkill.description}
                  </p>
                </div>

                <button
                  onClick={() => onApplySkill(selectedSkill)}
                  className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white rounded-lg text-xs font-bold font-mono flex items-center gap-1.5 shadow-lg shadow-emerald-950/40 shrink-0"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Load Pipeline
                </button>
              </div>

              {/* Sequential Steps List */}
              <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                <h4 className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-cyan-400" />
                  Execution Sequence Breakdown
                </h4>
                {selectedSkill.steps.map((step, idx) => (
                  <div
                    key={step.id || idx}
                    className="p-3 bg-neutral-900 border border-neutral-800/80 rounded-lg flex items-start gap-3"
                  >
                    <div className="w-6 h-6 rounded bg-neutral-800 border border-neutral-700 flex items-center justify-center text-xs font-mono font-bold text-cyan-400 shrink-0">
                      {idx + 1}
                    </div>
                    <div className="flex-1 overflow-hidden">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-neutral-200 truncate font-mono">
                          {step.name}
                        </span>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 bg-neutral-950 text-neutral-400 rounded border border-neutral-800">
                          {step.type}
                        </span>
                      </div>
                      <p className="text-[10px] text-neutral-400 mt-1 leading-relaxed">
                        {step.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-neutral-600 font-mono text-xs">
              Select a skill to inspect its multi-step pipeline.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
