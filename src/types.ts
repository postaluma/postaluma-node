// Written by tools/types.mjs from the API's description. Change nothing here.

export type Channel = {
  id: string;
  network: string;
  name: string;
  free_times: Array<string>;
  username: string | null;
  needs_reconnecting: boolean;
  reconnect_reason: string | null;
  paused: boolean;
  /** You can only save drafts for it (TikTok and Pinterest). */
  drafts_only: boolean;
  /** What a post there can’t go without. */
  needs: 'nothing' | 'image or video' | 'video';
  required_options: Array<string>;
  options: Array<string>;
  max_text: number;
  max_text_with_images: number;
  max_text_with_video: number;
  text_counted: string;
  max_images: number;
  max_videos: number;
  max_video_seconds: number | null;
  /** Both in one post. */
  images_with_videos: boolean;
  /** It takes the posts of `thread`. */
  threads: boolean;
  /** It takes a first_comment. */
  first_comments: boolean;
};

export type ChannelSet = {
  name: string;
  channel_ids: Array<string>;
  text: string | null;
  thread: Array<string>;
  first_comment: {
    text: string;
    after_minutes: number;
    at_likes: number | null;
  } | null;
  label: string | null;
  /** What only one of its channels has. */
  channels: Array<{
    id: string;
    own_text: string | null;
    own_first_comment: string | null;
    later_minutes: number;
    options: Record<string, unknown>;
  }>;
};

export type Post = {
  id: string;
  status:
    | 'draft'
    | 'scheduled'
    | 'publishing'
    | 'published'
    | 'partial'
    | 'failed';
  time: string | null;
  text: string;
  label: string | null;
  /** Whether the client said yes to it as it is now. false: it won’t go out before they do, and a change of its text, files or channels needs a new yes. null: this project doesn’t ask a client. */
  client_approved: boolean | null;
  /** sent_back: they want it changed first, and note says what. null: neither. */
  approval: {
    state: 'waiting' | 'sent_back';
    note: string | null;
  } | null;
  /** The posts that follow it. */
  thread: Array<string>;
  first_comment: {
    text: string;
    after_minutes: number;
    at_likes: number | null;
  } | null;
  media: Array<PostMedia>;
  channels: Array<PostChannel>;
};

export type PostChannel = {
  id: string;
  network: string;
  name: string;
  status: string;
  own_text: string | null;
  /** Empty: none on this channel. */
  own_first_comment: string | null;
  /** When it goes out there, or was planned to. */
  time: string | null;
  /** How long after the post’s time was chosen for it. */
  later_minutes: number;
  /** What became of the first comment, once the post is out. unsure: it may be there, so it isn’t sent again. */
  first_comment: {
    /** missed: the post never got the likes it waited for. */
    status: 'waiting' | 'sending' | 'out' | 'failed' | 'unsure' | 'missed';
    /** null while it waits for likes. */
    time: string | null;
    at_likes: number | null;
    reason: string | null;
  } | null;
  /** What became of the repost, once the post is out. */
  repost: {
    /** missed: the post never got the likes it waited for. */
    status: 'waiting' | 'sending' | 'out' | 'failed' | 'unsure' | 'missed';
    /** null while it waits for likes. */
    time: string | null;
    at_likes: number | null;
    reason: string | null;
  } | null;
  /** Media ids it goes without. */
  left_out: Array<string>;
  options: Record<string, unknown>;
  /** Where it is live. */
  link: string | null;
  published_at: string | null;
  /** Why it didn’t go out. */
  error: string | null;
  /** What didn’t work although it’s out, such as the rest of a thread. */
  remarks: Array<string>;
  /** How often people pressed its links. null: they aren’t counted. */
  link_clicks: number | null;
  /** What people did with it so far. null: the network doesn’t tell us (Pinterest, Telegram, Discord, WordPress and Ghost never do), or not yet. Networks count differently, so compare posts within one network and never add up numbers from several. */
  numbers: {
    views: number | null;
    likes: number | null;
    comments: number | null;
    shares: number | null;
    as_of: string;
  } | null;
};

export type PostMedia = {
  id: string;
  kind: string;
  name: string;
  alt: string | null;
  in_post: number;
  /** People tagged on Instagram. */
  tag_people: Array<{
    name: string;
  }>;
};

export type Note = {
  channel_id: string | null;
  network: string | null;
  text: string;
};

export type NewPostChannel = {
  /** The channel’s id, from GET /v1/channels. */
  id: string;
  /** This channel’s own text. Leave it out to use the post’s text. When changing a post: null to use the post’s text again. */
  text?: string | null;
  /** This channel’s own first comment, instead of the post’s. Empty: none on this channel. */
  first_comment?: string;
  /** How long after the post’s time it goes out on this channel. 0: at that time, with the others. Whoever goes first always goes at the post’s time. */
  later_minutes?: number;
  /** Media ids this channel goes without, for example when it takes fewer pictures than the others. */
  leave_out?: Array<string>;
  /** Settings only this channel’s network has. */
  options?: ChannelOptions;
};

/** Settings only this channel’s network has. */
export type ChannelOptions = {
  /** Instagram: feed or story. Facebook: feed, reel or story. A story is one image or an upright video, and its text stays out. */
  format?: 'feed' | 'story' | 'reel';
  /** Instagram: show a reel in the profile grid too. */
  share_to_feed?: boolean;
  /** Instagram, one video: show the reel only to people who don’t follow the account at first. manual: somebody has to show it to followers, in Instagram. auto: Instagram does if it does well. */
  trial_reel?: 'manual' | 'auto';
  /** Instagram posts and reels: up to 3 usernames invited as collaborators. The post shows on their profiles too once they accept. */
  collaborators?: Array<string>;
  /** Instagram reels: a song from Instagram’s library over the video. Tell them which one you took, so they can listen to it first. */
  song?: {
    /** From GET /v1/songs. Empty takes the song off. */
    id: string;
    /** As GET /v1/songs gave it. */
    title?: string;
    /** As GET /v1/songs gave it. */
    artist?: string;
    /** How loud the video’s own sound stays. As it is when left out. */
    video_volume?: number;
  };
  /** YouTube: the video’s title, required, up to 100 characters. TikTok: the title of a photo post, up to 90. Pinterest: the Pin’s title, up to 100. WordPress, Ghost and Dev.to: the article’s title, up to 200, on Dev.to 128 without its spaces; when left out it’s the text’s first line. LinkedIn: the title over pictures shown as pages, up to 100; the text’s first line when left out. */
  title?: string;
  /** Pinterest: the page the Pin leads to. When left out it’s the first link in the text. */
  link?: string;
  /** YouTube: who can watch it. Public when left out. */
  privacy?: 'public' | 'unlisted' | 'private';
  /** YouTube, WordPress, Ghost and Dev.to: tags. Dev.to takes four, each one word of small letters. */
  tags?: Array<string>;
  /** Dev.to: where the article was published first, when it’s also somewhere else. Search engines then show that one. */
  original_link?: string;
  /** WordPress: the name of a category that is on the site already. The site’s usual one when left out. */
  site_category?: string;
  /** YouTube: the category. YouTube picks when left out. */
  category?:
    | 'Film & Animation'
    | 'Autos & Vehicles'
    | 'Music'
    | 'Pets & Animals'
    | 'Sports'
    | 'Travel & Events'
    | 'Gaming'
    | 'People & Blogs'
    | 'Comedy'
    | 'Entertainment'
    | 'News & Politics'
    | 'Howto & Style'
    | 'Education'
    | 'Science & Technology'
    | 'Nonprofits & Activism';
  /** YouTube: false to publish without telling the subscribers. They are told when left out. */
  notify_subscribers?: boolean;
  /** YouTube: the video is made for children. */
  made_for_kids?: boolean;
  /** YouTube: somebody paid for it. */
  paid_promotion?: boolean;
  /** YouTube, TikTok and Instagram: it shows realistic scenes made or changed with AI. Facebook and Threads: the post has content made with AI. Not for stories. Dev.to: the article was partly made with AI. */
  ai_generated?: boolean;
  /** Mastodon: who can see it. */
  visibility?: 'public' | 'unlisted' | 'private';
  /** Not on a Page. */
  connections_only?: boolean;
  /** LinkedIn: several pictures become pages to swipe through, as a document, instead of a grid. Good for slides. Their alt text doesn’t go with them. */
  as_pages?: boolean;
  /** Mastodon: hides the post behind this warning. */
  content_warning?: string;
  /** Threads and Bluesky: who can reply. following: people the account follows. nobody: Bluesky only. */
  replies_from?: 'followers' | 'following' | 'mentioned' | 'nobody';
  /** Threads: the one topic the post is about, up to 50 characters, without # and without . or &. */
  topic?: string;
  /** Threads and Mastodon: pictures and videos stay blurred until somebody presses them, for spoilers or sensitive scenes. */
  hide_media?: boolean;
  /** Mastodon and Bluesky: what the text is written in, as two letters. People there can choose which languages they see. */
  language?:
    | 'aa'
    | 'ab'
    | 'ae'
    | 'af'
    | 'ak'
    | 'am'
    | 'an'
    | 'ar'
    | 'as'
    | 'av'
    | 'ay'
    | 'az'
    | 'ba'
    | 'be'
    | 'bg'
    | 'bi'
    | 'bm'
    | 'bn'
    | 'bo'
    | 'br'
    | 'bs'
    | 'ca'
    | 'ce'
    | 'ch'
    | 'co'
    | 'cr'
    | 'cs'
    | 'cu'
    | 'cv'
    | 'cy'
    | 'da'
    | 'de'
    | 'dv'
    | 'dz'
    | 'ee'
    | 'el'
    | 'en'
    | 'eo'
    | 'es'
    | 'et'
    | 'eu'
    | 'fa'
    | 'ff'
    | 'fi'
    | 'fj'
    | 'fo'
    | 'fr'
    | 'fy'
    | 'ga'
    | 'gd'
    | 'gl'
    | 'gu'
    | 'gv'
    | 'ha'
    | 'he'
    | 'hi'
    | 'ho'
    | 'hr'
    | 'ht'
    | 'hu'
    | 'hy'
    | 'hz'
    | 'ia'
    | 'id'
    | 'ie'
    | 'ig'
    | 'ii'
    | 'ik'
    | 'io'
    | 'is'
    | 'it'
    | 'iu'
    | 'ja'
    | 'jv'
    | 'ka'
    | 'kg'
    | 'ki'
    | 'kj'
    | 'kk'
    | 'kl'
    | 'km'
    | 'kn'
    | 'ko'
    | 'kr'
    | 'ks'
    | 'ku'
    | 'kv'
    | 'kw'
    | 'ky'
    | 'la'
    | 'lb'
    | 'lg'
    | 'li'
    | 'ln'
    | 'lo'
    | 'lt'
    | 'lu'
    | 'lv'
    | 'mg'
    | 'mh'
    | 'mi'
    | 'mk'
    | 'ml'
    | 'mn'
    | 'mr'
    | 'ms'
    | 'mt'
    | 'my'
    | 'na'
    | 'nb'
    | 'nd'
    | 'ne'
    | 'ng'
    | 'nl'
    | 'nn'
    | 'no'
    | 'nr'
    | 'nv'
    | 'ny'
    | 'oc'
    | 'oj'
    | 'om'
    | 'or'
    | 'os'
    | 'pa'
    | 'pi'
    | 'pl'
    | 'ps'
    | 'pt'
    | 'qu'
    | 'rm'
    | 'rn'
    | 'ro'
    | 'ru'
    | 'rw'
    | 'sa'
    | 'sc'
    | 'sd'
    | 'se'
    | 'sg'
    | 'si'
    | 'sk'
    | 'sl'
    | 'sm'
    | 'sn'
    | 'so'
    | 'sq'
    | 'sr'
    | 'ss'
    | 'st'
    | 'su'
    | 'sv'
    | 'sw'
    | 'ta'
    | 'te'
    | 'tg'
    | 'th'
    | 'ti'
    | 'tk'
    | 'tl'
    | 'tn'
    | 'to'
    | 'tr'
    | 'ts'
    | 'tt'
    | 'ty'
    | 'ug'
    | 'uk'
    | 'ur'
    | 'uz'
    | 've'
    | 'vi'
    | 'vo'
    | 'wa'
    | 'wo'
    | 'xh'
    | 'yi'
    | 'yo'
    | 'za'
    | 'zh'
    | 'zu';
  /** Bluesky and Mastodon: the account reposts its own post once, later. */
  repost?: {
    /** How long after the post, at least 60. 0 for no repost. */
    after_minutes?: number;
    /** Instead of after_minutes: once the post has so many likes, within 14 days. Only on Bluesky, Facebook, Instagram, Mastodon, Threads and YouTube; the others don’t tell us likes. */
    at_likes?: number;
  };
  /** Mastodon, Threads, LinkedIn, Telegram and Discord: a poll. The text is the question, on LinkedIn up to 140 characters. Not together with files. */
  poll?: {
    /** 2 or more. Mastodon takes 4 of 50 characters, Threads 4 of 25, LinkedIn 4 of 30, Telegram 12 of 100, Discord 10 of 55. */
    answers: Array<string>;
    /** How long people can vote, 24 if not given. Threads decides itself. LinkedIn has 24, 72, 168 and 336, and takes the next longer one. */
    hours?: number;
    /** People may choose several answers. Not on Threads or LinkedIn. */
    multiple?: boolean;
  };
  /** Telegram and Discord: send it without a sound. */
  silent?: boolean;
  /** Telegram, Facebook, LinkedIn, Bluesky and Discord: no preview of the links in the text. */
  hide_link_preview?: boolean;
  /** Discord: whoever the text mentions is notified, with @everyone the whole server. Without it nobody is. */
  notify?: boolean;
  /** Telegram: a button under the post, up to 40 characters. Not under several files. */
  button_text?: string;
  /** Telegram: the page the button opens. Without it, the first link in the text. */
  button_link?: string;
  /** Telegram: the text above the images and videos instead of under them. */
  text_above?: boolean;
  /** Telegram: pin the post once it’s out. The bot needs the right to edit messages in the channel, or to pin them in a group. */
  pin?: boolean;
};

export type NewPostMedia = {
  /** From POST /v1/media or GET /v1/posts. */
  id?: string;
  /** Instead of id: the public https address of the file itself, up to 10 in one call. */
  url?: string;
  /** What the picture or video shows, for people who can’t see it. */
  alt?: string;
  /** Which post of the thread it goes in: 1 is the first post, and also where it goes when you leave this out. 2 is the first of `thread`. Later posts take only images. */
  in_post?: number;
  /** Instagram: up to 20 people tagged in it. A picture needs x and y, where the name sits; a video takes only names. Empty for none. */
  tag_people?: Array<{
    /** Their Instagram username. */
    name: string;
    /** On a picture: 0 left, 1 right. */
    x?: number;
    /** On a picture: 0 top, 1 bottom. */
    y?: number;
  }>;
};

export type Media = {
  id: string;
  kind: string;
  name: string;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
};

export type ChannelResult = {
  id: string;
  network: string;
  name: string;
  /** Counted once a day. since: the start of the time asked for, or the day we began to count, if that was later. null: the network doesn’t tell us, or not yet. */
  followers: {
    now: number;
    change: number;
    /** The first day counted, 2026-12-01. */
    since: string;
  } | null;
  /** The profile itself in that time, with posts that went out elsewhere. people_a_day: on a usual day. Only Instagram, Facebook and Threads tell; null: not told, or not yet. */
  account: {
    days_known: number;
    views: number | null;
    people_a_day: number | null;
    interactions: number | null;
    profile_visits: number | null;
    profile_clicks: number | null;
  } | null;
  /** How many went out. */
  posts: number;
  link_clicks: number | null;
  /** Of all those posts together, so far. null: the network doesn’t tell us, or its posts may only be looked at one by one (YouTube). Networks count differently: compare within a channel, and never add up several. */
  numbers: {
    views: number | null;
    likes: number | null;
    comments: number | null;
    shares: number | null;
  } | null;
  /** date: the latest posts, because there are no numbers to compare. */
  sorted_by: 'date' | 'clicks' | 'views' | 'likes' | 'comments' | 'shares';
  top_posts: Array<TopPost>;
};

export type TopPost = {
  post_id: string;
  /** As it was on this channel, the first 500 characters. */
  text: string;
  /** image or video, one for each file. */
  media: Array<string>;
  /** Where it is live. */
  link: string | null;
  published_at: string;
  link_clicks: number | null;
  numbers: {
    views: number | null;
    likes: number | null;
    comments: number | null;
    shares: number | null;
    as_of: string;
  } | null;
};

export type Comment = {
  id: string;
  /** null: the network doesn’t say who. */
  name: string | null;
  /** Empty for a picture or a sticker. */
  text: string;
  at: string;
  likes: number | null;
  /** Written by the channel itself. */
  is_ours: boolean;
  is_hidden: boolean;
  /** It can be answered from here. */
  can_answer: boolean;
  suggested_answer: string | null;
  url: string | null;
  /** The oldest first. */
  answers: Array<{
    id: string;
    /** null: the network doesn’t say who. */
    name: string | null;
    /** Empty for a picture or a sticker. */
    text: string;
    at: string;
    likes: number | null;
    /** Written by the channel itself. */
    is_ours: boolean;
    is_hidden: boolean;
    /** It can be answered from here. */
    can_answer: boolean;
    suggested_answer: string | null;
    url: string | null;
  }>;
};

export type Song = {
  id: string;
  title: string;
  artist: string | null;
  duration_seconds: number | null;
};

export type Webhook = {
  id: string;
  url: string;
  created_at: string;
  /** What was wrong with the last message, if it didn’t arrive. */
  error: string | null;
};

/** Your channels */
export type ListChannelsAnswer = {
  project: string;
  time_zone: string;
  now: string;
  free_times: Array<string>;
  calendar_url: string;
  /** How its posts should sound. null: nobody described it. */
  writing_style: string | null;
  needs_ok: boolean;
  /** A set may also hold what such a post begins with: a text to fill in or build on, a first comment, a label, a channel’s own text and options. */
  channel_sets: Array<ChannelSet>;
  /** Nobody outside sees them. */
  labels: Array<string>;
  /** Links to these sites get utm_source, utm_medium and, from the label, utm_campaign when a post goes out. Write them without. */
  tagged_sites: Array<string>;
  /** Links go out as short ones that count clicks: link_clicks on a post. Write the full address, never a short one. */
  counts_clicks: boolean;
  channels: Array<Channel>;
};

/** Your posts */
export type ListPostsQuery = {
  /** From this time on, like 2027-01-15 or 2027-01-15T09:00. Leaves out drafts without a time. */
  from?: string;
  /** Up to this time, not included. */
  to?: string;
  /** Only these. “partial” is out on some channels and not on others. */
  status?: Array<
    'draft' | 'scheduled' | 'publishing' | 'published' | 'partial' | 'failed'
  >;
  /** Up to 100; 50 when left out. */
  limit?: number;
};

/** Your posts */
export type ListPostsAnswer = {
  time_zone: string;
  posts: Array<Post>;
  /** There are more: give from and to, or a status. */
  has_more: boolean;
};

/** Create a post */
export type CreatePostBody = {
  /** The text for all channels. */
  text: string;
  /** Where it goes. */
  channels: Array<NewPostChannel>;
  /** Posts that follow the first one as a thread, in order. Only channels with threads get them; the others get the first post. Each has to fit the channel’s max_text. */
  thread?: Array<string>;
  /** A comment from the same account under its own post, for example a link or more hashtags. Only channels with first_comments get it. */
  first_comment?: {
    /** Empty for none. */
    text: string;
    /** How long after the post. Right away when left out. */
    after_minutes?: number;
    /** Instead of after_minutes: once the post has so many likes, within 14 days. Only on Bluesky, Facebook, Instagram, Mastodon, Threads and YouTube; the others don’t tell us likes. */
    at_likes?: number;
  };
  /** Images and videos, in order. */
  media?: Array<NewPostMedia>;
  /** When it goes out, like 2027-01-15T09:00. Without an offset it’s the project’s time zone (see GET /v1/channels); 2027-01-15T09:00+01:00 works too. “now” posts it right away. “next” takes the next free one of your posting times. */
  time?: string;
  /** One of labels from GET /v1/channels, by its name. Empty takes it off. */
  label?: string;
  /** Leave it out: with a time it’s scheduled, without one it’s a draft. “draft” with a time is a draft that sits at that time in the calendar. */
  save_as?: 'draft' | 'scheduled';
};

/** Create a post */
export type CreatePostAnswer = {
  post: Post;
  /** What stops it from going out. */
  problems: Array<Note>;
  /** Good to know. These stop nothing. */
  notes: Array<Note>;
};

/** Check a post */
export type CheckPostBody = {
  /** The text for all channels. */
  text?: string;
  /** Where it should go. */
  channels: Array<NewPostChannel>;
  /** Posts that follow the first one as a thread, in order. Only channels with threads get them; the others get the first post. Each has to fit the channel’s max_text. */
  thread?: Array<string>;
  /** A comment from the same account under its own post, for example a link or more hashtags. Only channels with first_comments get it. */
  first_comment?: {
    /** Empty for none. */
    text: string;
    /** How long after the post. Right away when left out. */
    after_minutes?: number;
    /** Instead of after_minutes: once the post has so many likes, within 14 days. Only on Bluesky, Facebook, Instagram, Mastodon, Threads and YouTube; the others don’t tell us likes. */
    at_likes?: number;
  };
  /** Images and videos, in order. Only with an id: checking saves nothing. */
  media?: Array<NewPostMedia>;
  /** When it goes out, like 2027-01-15T09:00. Without an offset it’s the project’s time zone (see GET /v1/channels); 2027-01-15T09:00+01:00 works too. “now” posts it right away. “next” takes the next free one of your posting times. */
  time?: string;
};

/** Check a post */
export type CheckPostAnswer = {
  ok: boolean;
  /** What stops it from going out. */
  problems: Array<Note>;
  /** Good to know. These stop nothing. */
  notes: Array<Note>;
};

/** One post */
export type GetPostAnswer = {
  post: Post;
};

/** Change or move a post */
export type UpdatePostBody = {
  /** The new text for all channels. A channel with a text of its own keeps it. */
  text?: string;
  /** All channels it should go to: one you leave out is taken off the post. For a channel it already has, the text and options you leave out stay. */
  channels?: Array<NewPostChannel>;
  /** All posts that follow the first one, in order. Empty for none. */
  thread?: Array<string>;
  /** A comment from the same account under its own post, for example a link or more hashtags. Only channels with first_comments get it. Empty text for none. */
  first_comment?: {
    /** Empty for none. */
    text: string;
    /** How long after the post. Right away when left out. */
    after_minutes?: number;
    /** Instead of after_minutes: once the post has so many likes, within 14 days. Only on Bluesky, Facebook, Instagram, Mastodon, Threads and YouTube; the others don’t tell us likes. */
    at_likes?: number;
  };
  /** All its images and videos, in order. Empty for none. */
  media?: Array<NewPostMedia>;
  /** When it goes out, like 2027-01-15T09:00. Without an offset it’s the project’s time zone (see GET /v1/channels); 2027-01-15T09:00+01:00 works too. “now” posts it right away. “next” takes the next free one of your posting times. */
  time?: string;
  /** One of labels from GET /v1/channels, by its name. Empty takes it off. */
  label?: string;
  /** “scheduled” plans a draft, “draft” takes a planned post off the schedule. Leave it out to keep it as it is. */
  save_as?: 'draft' | 'scheduled';
};

/** Change or move a post */
export type UpdatePostAnswer = {
  post: Post;
  /** What stops it from going out. */
  problems: Array<Note>;
  /** Good to know. These stop nothing. */
  notes: Array<Note>;
};

/** Delete a post */
export type DeletePostAnswer = {
  id: string;
};

/** What did best */
export type GetResultsQuery = {
  /** Posts that went out in the last so many days. 30 when left out. */
  days?: 7 | 30 | 90;
  /** Only these channels. All when left out. */
  channel_ids?: Array<string>;
  /** What puts a post first. best, when left out: views where the network tells them, otherwise likes, otherwise link clicks. date: the latest first. */
  sort?: 'best' | 'date' | 'clicks' | 'views' | 'likes' | 'comments' | 'shares';
  /** Posts per channel, up to 50; 5 when left out. */
  limit?: number;
};

/** What did best */
export type GetResultsAnswer = {
  time_zone: string;
  days: number;
  /** Channels without a post in that time are left out. */
  channels: Array<ChannelResult>;
};

/** Posts with comments */
export type ListCommentsQuery = {
  /** Only posts with something new. */
  only_new?: boolean;
};

/** Posts with comments */
export type ListCommentsAnswer = {
  time_zone: string;
  posts: Array<{
    post_id: string;
    channel_id: string;
    network: string;
    /** How the post begins. */
    text: string;
    published_at: string;
    comments: number;
    is_new: boolean;
    open: string;
  }>;
};

/** Comments under a post */
export type ReadCommentsQuery = {
  /** Which channel, from GET /v1/comments. May be left out when only one has comments. */
  channel_id?: string;
  /** next_page of the answer before, for older ones. */
  page?: string;
};

/** Comments under a post */
export type ReadCommentsAnswer = {
  time_zone: string;
  network: string;
  comments: Array<Comment>;
  next_page: string | null;
  open: string;
};

/** Suggest answers to comments */
export type SuggestAnswersBody = {
  /** Which channel, from GET /v1/comments. May be left out when only one has comments. */
  channel_id?: string;
  answers: Array<{
    /** The id of the comment, from GET /v1/posts/{id}/comments. */
    comment_id: string;
    /** What the channel would answer, as plain text. */
    text: string;
  }>;
};

/** Suggest answers to comments */
export type SuggestAnswersAnswer = {
  suggested: number;
  open: string;
};

/** Songs for a reel */
export type FindSongsQuery = {
  /** An Instagram channel, from GET /v1/channels. */
  channel_id?: string;
  /** A title, an artist or a mood. Without it, what’s popular now. */
  search?: string;
};

/** Songs for a reel */
export type FindSongsAnswer = {
  songs: Array<Song>;
};

/** Make a link for a client */
export type SharePostsBody = {
  /** The ids of 1 to 100 posts. */
  post_ids: Array<string>;
};

/** Make a link for a client */
export type SharePostsAnswer = {
  link: string;
  ends_at: string | null;
};

/** Your link page */
export type GetLinkPageAnswer = {
  address: string;
  title: string;
  text: string | null;
  /** From top to bottom. */
  links: Array<{
    title: string;
    url: string;
    presses: number;
  }>;
  visits: number;
};

/** Change your link page */
export type UpdateLinkPageBody = {
  /** The name on top, up to 60 characters. */
  title?: string;
  /** The line under it, up to 200 characters. Empty for none. */
  text?: string;
  /** All links from top to bottom, also those that stay: call GET /v1/link-page first. One you leave out is taken off the page. */
  links?: Array<{
    /** What the button says, up to 80 characters. The site’s name when left out. */
    title?: string;
    /** A web address, an email address or a phone number. */
    url: string;
  }>;
};

/** Change your link page */
export type UpdateLinkPageAnswer = {
  address: string;
  title: string;
  text: string | null;
  /** From top to bottom. */
  links: Array<{
    title: string;
    url: string;
    presses: number;
  }>;
  visits: number;
};

/** Your webhooks */
export type ListWebhooksAnswer = {
  webhooks: Array<Webhook>;
};

/** Add a webhook */
export type AddWebhookBody = {
  /** It has to start with https:// and be public. */
  url: string;
};

/** Add a webhook */
export type AddWebhookAnswer = {
  webhook: Webhook;
  secret: string;
};

/** Delete a webhook */
export type DeleteWebhookAnswer = {
  id: string;
};

/** Add an image or video */
export type AddMediaBody = {
  /** The address of the file itself, not of a page that shows it. It has to open without signing in. */
  url: string;
  /** A file name, to tell it apart later. */
  name?: string;
};

/** Add an image or video */
export type AddMediaAnswer = {
  media: Media;
};

/** What a webhook gets once a post is finished. */
export type WebhookEvent = {
  type: 'post.finished';
  timestamp: string;
  data: {
    post: Post;
  };
};
