import React, { useMemo, useState } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table';
import {
  Search,
  FolderOpen,
  Trash2,
  ExternalLink,
  UploadCloud,
  Film,
  ArrowUpDown,
} from 'lucide-react';
import type { HealthResponse, SourceVideoListItemDto } from '@clip-batch/shared';
import { formatSecondsToMmSs } from '../lib/api.js';
import { VideoStatusBadge } from './StatusBadge.js';
import { EasyHowItWorksWidget } from './BentoWidgets.js';

interface VideosTableProps {
  videos: SourceVideoListItemDto[];
  health?: HealthResponse;
  onOpenGallery: (videoId: string) => void;
  onOpenFolder: (videoId: string) => void;
  onDeleteVideo: (videoId: string) => void;
}

const columnHelper = createColumnHelper<SourceVideoListItemDto>();

export const VideosTable: React.FC<VideosTableProps> = ({
  videos,
  health,
  onOpenGallery,
  onOpenFolder,
  onDeleteVideo,
}) => {
  const [globalFilter, setGlobalFilter] = useState('');
  const [dateFilter, setDateFilter] = useState<'ALL' | 'TODAY' | 'WEEK'>('ALL');
  const [sorting, setSorting] = useState<SortingState>([
    { id: 'createdAt', desc: true },
  ]);

  const filteredData = useMemo(() => {
    if (dateFilter === 'ALL') return videos;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(startOfToday.getTime() - 7 * 24 * 60 * 60 * 1000);

    return videos.filter((v) => {
      const d = new Date(v.createdAt);
      if (dateFilter === 'TODAY') return d >= startOfToday;
      if (dateFilter === 'WEEK') return d >= startOfWeek;
      return true;
    });
  }, [videos, dateFilter]);

  const columns = useMemo(
    () => [
      columnHelper.accessor((row) => `${row.title ?? ''} ${row.channelName ?? ''} ${row.youtubeId}`, {
        id: 'video',
        header: 'YouTube Video',
        cell: (info) => {
          const v = info.row.original;
          return (
            <div className="flex items-center gap-3.5 min-w-[240px]">
              <button
                type="button"
                onClick={() => onOpenGallery(v.id)}
                className="relative w-24 h-14 rounded-2xl overflow-hidden bg-white border border-[#E8E6E0] shrink-0 group cursor-pointer shadow-2xs"
              >
                {v.thumbnailUrl ? (
                  <img
                    src={v.thumbnailUrl}
                    alt={v.title || v.youtubeId}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#8E8E8E]">
                    <Film className="w-5 h-5" />
                  </div>
                )}
                {v.durationSec ? (
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-[#141414]/85 text-[10px] font-semibold text-white">
                    {formatSecondsToMmSs(v.durationSec)}
                  </span>
                ) : null}
              </button>

              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenGallery(v.id)}
                  className="text-sm font-bold text-[#141414] hover:text-[#E06348] text-left line-clamp-1 transition-colors cursor-pointer"
                >
                  {v.title || `YouTube Video (${v.youtubeId})`}
                </button>
                <div className="flex items-center gap-2 text-xs text-[#8E8E8E] mt-0.5">
                  <span>{v.channelName || 'YouTube'}</span>
                  <span>•</span>
                  <span>{v.requestedCount} Shorts</span>
                </div>
                {v.errorMessage ? (
                  <p className="text-xs text-rose-600 mt-1 line-clamp-1" title={v.errorMessage}>
                    {v.errorMessage}
                  </p>
                ) : null}
              </div>
            </div>
          );
        },
      }),
      columnHelper.accessor('status', {
        header: 'Status',
        cell: (info) => {
          const v = info.row.original;
          return (
            <div className="space-y-1.5 min-w-[155px]">
              <VideoStatusBadge
                status={v.status}
                readyClips={v.readyClips}
                totalClips={v.totalClips || v.requestedCount}
                progress={v.progress}
              />
              <div className="w-36 h-1.5 bg-[#E6E4DF] rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    v.status === 'FAILED'
                      ? 'bg-rose-500'
                      : v.status === 'COMPLETED'
                      ? 'bg-[#141414]'
                      : 'bg-[#E06348]'
                  }`}
                  style={{ width: `${Math.max(4, Math.min(100, v.progress))}%` }}
                />
              </div>
            </div>
          );
        },
      }),
      columnHelper.accessor('uploadedClips', {
        header: 'Uploaded to YT',
        cell: (info) => {
          const v = info.row.original;
          const total = v.totalClips || v.requestedCount;
          return (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E8E6E0] text-xs text-[#5C5C5C]">
              <UploadCloud className="w-3.5 h-3.5 text-[#E06348]" />
              <span className="font-bold text-[#141414]">{v.uploadedClips}</span>
              <span className="text-[#8E8E8E]">/ {total}</span>
            </div>
          );
        },
      }),
      columnHelper.accessor('createdAt', {
        header: ({ column }) => (
          <button
            type="button"
            onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
            className="inline-flex items-center gap-1 hover:text-[#141414] cursor-pointer"
          >
            Date
            <ArrowUpDown className="w-3.5 h-3.5" />
          </button>
        ),
        cell: (info) => {
          const d = new Date(info.getValue());
          return (
            <span className="text-xs text-[#7A7A7A] whitespace-nowrap font-medium">
              {d.toLocaleDateString()}{' '}
              {d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          );
        },
      }),
      columnHelper.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        cell: (info) => {
          const v = info.row.original;
          return (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => onOpenGallery(v.id)}
                className="px-4 py-2 rounded-full bg-[#E06348] hover:bg-[#d1563b] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                View Shorts
              </button>
              <button
                type="button"
                onClick={() => onOpenFolder(v.id)}
                title="Open folder on your PC"
                className="w-9 h-9 rounded-full bg-white hover:bg-[#141414] text-[#141414] hover:text-white border border-[#E6E4DF] flex items-center justify-center transition-colors cursor-pointer"
              >
                <FolderOpen className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteVideo(v.id)}
                title="Delete batch"
                className="w-9 h-9 rounded-full bg-white hover:bg-rose-50 text-[#8E8E8E] hover:text-rose-600 border border-[#E6E4DF] flex items-center justify-center transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          );
        },
      }),
    ],
    [onOpenGallery, onOpenFolder, onDeleteVideo]
  );

  const table = useReactTable({
    data: filteredData,
    columns,
    state: {
      globalFilter,
      sorting,
    },
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-fade-up">
      {/* LEFT 8 COLS: Your Shorts Batches Table */}
      <div className="lg:col-span-8 rounded-[32px] bg-[#F4F3EF] border border-[#ECEAE4] p-6 bento-card-hover space-y-4 flex flex-col justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#141414]">
              Your Generated Shorts Batches ({filteredData.length}{dateFilter !== 'ALL' ? ` of ${videos.length}` : ''})
            </h3>
            <p className="text-xs text-[#7A7A7A]">
              Click <strong>View Shorts</strong> on any video to watch clips, copy titles, or open the folder on your PC
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#8E8E8E] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={globalFilter}
              onChange={(e) => setGlobalFilter(e.target.value)}
              placeholder="Search your videos..."
              className="w-full pl-10 pr-4 py-2 rounded-full bg-white border border-[#E8E6E0] text-xs font-medium text-[#141414] placeholder:text-[#9E9D99] focus:outline-none focus:border-[#E06348]"
            />
          </div>
        </div>

        {/* Date Categories Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#ECEAE4]">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="text-[11px] font-bold text-[#8E8E8E] uppercase tracking-wider mr-1">
              Date Filter:
            </span>
            <button
              type="button"
              onClick={() => setDateFilter('ALL')}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                dateFilter === 'ALL'
                  ? 'bg-[#141414] text-white shadow-2xs'
                  : 'bg-white text-[#7A7A7A] hover:bg-[#ECEAE4] border border-[#EFECE6]'
              }`}
            >
              All Time ({videos.length})
            </button>
            <button
              type="button"
              onClick={() => setDateFilter('TODAY')}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                dateFilter === 'TODAY'
                  ? 'bg-[#E06348] text-white shadow-2xs'
                  : 'bg-white text-[#7A7A7A] hover:bg-[#ECEAE4] border border-[#EFECE6]'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setDateFilter('WEEK')}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                dateFilter === 'WEEK'
                  ? 'bg-[#E06348] text-white shadow-2xs'
                  : 'bg-white text-[#7A7A7A] hover:bg-[#ECEAE4] border border-[#EFECE6]'
              }`}
            >
              Past 7 Days
            </button>
          </div>
          {dateFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setDateFilter('ALL')}
              className="text-xs font-bold text-[#E06348] hover:underline cursor-pointer"
            >
              Reset Date Filter
            </button>
          )}
        </div>

        {videos.length === 0 ? (
          <div className="bg-white rounded-[24px] border border-[#EFECE6] p-10 text-center my-auto">
            <Film className="w-9 h-9 text-[#E06348] mx-auto mb-2.5 animate-float-slow" />
            <p className="text-sm font-bold text-[#141414]">
              No Shorts created yet
            </p>
            <p className="text-xs text-[#8E8E8E] mt-1 max-w-md mx-auto">
              Paste a YouTube link in <strong>Step 1</strong> above, pick your screen style in <strong>Step 2</strong>, and click <strong>Create Shorts</strong>.
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-[24px] border border-[#EFECE6] overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  {table.getHeaderGroups().map((headerGroup) => (
                    <tr
                      key={headerGroup.id}
                      className="border-b border-[#EFECE6] bg-[#FAF9F6]"
                    >
                      {headerGroup.headers.map((header) => (
                        <th
                          key={header.id}
                          className="py-3 px-4 text-[11px] font-bold text-[#8E8E8E] uppercase tracking-wider"
                        >
                          {header.isPlaceholder
                            ? null
                            : flexRender(
                                header.column.columnDef.header,
                                header.getContext()
                              )}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody className="divide-y divide-[#F2F0EA]">
                  {table.getRowModel().rows.length === 0 ? (
                    <tr>
                      <td colSpan={columns.length} className="py-12 px-4 text-center">
                        <div className="flex flex-col items-center justify-center space-y-2">
                          <Search className="w-8 h-8 text-[#E06348] mb-1" />
                          <p className="text-sm font-bold text-[#141414]">
                            No Data Found
                          </p>
                          <p className="text-xs text-[#8E8E8E] max-w-sm">
                            No video batches matched your search query or selected date filter.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setGlobalFilter('');
                              setDateFilter('ALL');
                            }}
                            className="mt-2 px-4 py-1.5 rounded-full bg-[#141414] hover:bg-[#E06348] text-white text-xs font-bold transition-all cursor-pointer shadow-2xs"
                          >
                            Reset Filters & Show All
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    table.getRowModel().rows.map((row) => (
                      <tr
                        key={row.id}
                        className="hover:bg-[#FAF9F6] transition-colors"
                      >
                        {row.getVisibleCells().map((cell) => (
                          <td key={cell.id} className="py-3.5 px-4 align-middle">
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext()
                            )}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* RIGHT 4 COLS: Plain-English 3-Step Visual Guide */}
      <div className="lg:col-span-4">
        <EasyHowItWorksWidget health={health} />
      </div>
    </div>
  );
};
