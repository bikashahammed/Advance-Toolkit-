import React from 'react';
import { Lock } from 'lucide-react';
import { ToolDefinition, ToolkitSettings, WorkspaceRecord } from '../types/toolkit';
import { LinkAndWebsiteTools } from './tools/LinkAndWebsiteTools';
import { BusinessAndDataTools } from './tools/BusinessAndDataTools';
import { ReviewFinderToolFrame } from './tools/ReviewFinderToolFrame';
import { ProfileShortUrlTool } from './tools/ProfileShortUrlTool';

interface ToolRunnerModalProps {
  tool: ToolDefinition | null;
  settings: ToolkitSettings;
  workspaceRecords: WorkspaceRecord[];
  onClose: () => void;
  onBackToTools?: () => void;
  onOpenSettings?: () => void;
  onSaveRecords: (items: Array<Partial<WorkspaceRecord> & { title: string }>) => Promise<void>;
  onRecordRun: (toolId: string, summary: string, duplicatesDelta?: number) => Promise<void>;
  onNotify: (msg: string) => void;
  guardRun: <T>(toolId: string, fn: () => Promise<T>) => Promise<T>;
}

const LINK_AND_WEB_IDS = new Set([
  'link-extractor',
  'url-cleaner',
  'duplicate-url-remover',
  'redirect-url-analyzer',
  'website-data-extractor',
  'website-analyzer',
  'domain-info',
  'technology-detector',
]);

// Tools that already render their own full Review Finder / cosmic header & footer natively
const NATIVE_COSMIC_TOOL_IDS = new Set([
  'review-finder',
  'social-profile-organizer',
  'profile-name-short-url',
  'mail-hunter',
]);

export function ToolRunnerModal({
  tool,
  settings,
  workspaceRecords,
  onClose,
  onBackToTools,
  onOpenSettings,
  onSaveRecords,
  onRecordRun,
  onNotify,
  guardRun,
}: ToolRunnerModalProps) {
  if (!tool) return null;

  const isEnabled = settings.enabledTools[tool.id] !== false;
  const isNativeCosmic = isEnabled && NATIVE_COSMIC_TOOL_IDS.has(tool.id);

  return (
    <ReviewFinderToolFrame
      toolId={tool.id}
      title={tool.name}
      subtitle={tool.shortDesc || tool.category}
      footerText={
        tool.id === 'gmaps-business-extractor'
          ? 'Google Maps Business Data Extractor'
          : tool.category
      }
      nativeDesign={isNativeCosmic}
      hideFooter={tool.id === 'gmaps-business-extractor'}
      onBackHome={onClose}
      onBackToTools={onBackToTools}
      language={settings.general?.language}
    >
      {!isEnabled ? (
        <div className="p-6 rounded-2xl bg-[#0b1342]/80 border border-cyan-400/35 text-center space-y-2">
          <Lock className="w-8 h-8 text-cyan-300 mx-auto" />
          <h3 className="text-sm font-bold text-white">
            Tool Disabled in Settings
          </h3>
          <p className="text-xs text-slate-300 max-w-md mx-auto">
            {tool.whenDisabled} Enable it from Settings to restore execution.
          </p>
        </div>
      ) : tool.id === 'profile-name-short-url' ? (
        <ProfileShortUrlTool
          featureToggles={settings.featureToggles}
          onSaveRecords={onSaveRecords}
          onRecordRun={(summary, delta) => onRecordRun(tool.id, summary, delta)}
          onNotify={onNotify}
          guardRun={(fn) => guardRun(tool.id, fn)}
        />
      ) : LINK_AND_WEB_IDS.has(tool.id) ? (
        <LinkAndWebsiteTools
          toolId={tool.id}
          settings={settings}
          onOpenSettings={onOpenSettings}
          onSaveRecords={onSaveRecords}
          onRecordRun={(summary, delta) => onRecordRun(tool.id, summary, delta)}
          onNotify={onNotify}
          guardRun={(fn) => guardRun(tool.id, fn)}
        />
      ) : (
        <BusinessAndDataTools
          toolId={tool.id}
          settings={settings}
          onOpenSettings={onOpenSettings}
          workspaceRecords={workspaceRecords}
          onSaveRecords={onSaveRecords}
          onRecordRun={(summary, delta) => onRecordRun(tool.id, summary, delta)}
          onNotify={onNotify}
          guardRun={(fn) => guardRun(tool.id, fn)}
        />
      )}
    </ReviewFinderToolFrame>
  );
}
