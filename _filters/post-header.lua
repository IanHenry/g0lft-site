-- Post header: on a post, put its type and date above the heading and its
-- description below it as a standfirst. A post is any page inside one of the
-- four post folders. A project page gets the same treatment, with its status
-- in place of a date. Other pages are left alone.
--
-- If a post has no heading of its own that matches its title, one is added, so
-- that no post is left without a visible title (Quarto's own title block is
-- hidden by the theme).

local kinds = {
  ["blog-posts"] = "Blog",
  ["thinking-posts"] = "Thinking",
  ["guides-posts"] = "Guide",
  ["notebook-posts"] = "Notebook",
  ["projects"] = "Project",
}

local months = {
  "January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December",
}

local function long_date(s)
  local y, m, d = s:match("^(%d%d%d%d)-(%d%d)-(%d%d)")
  if not y then
    return s
  end
  return string.format("%d %s %s", tonumber(d), months[tonumber(m)], y)
end

local function squash(s)
  return (s:gsub("%s+", " "):gsub("^ ", ""):gsub(" $", ""))
end

function Pandoc(doc)
  if not quarto.doc.is_format("html") then
    return nil
  end

  local input = (quarto.doc.input_file or ""):gsub("\\", "/")
  -- the path inside the site, so a folder name above the repository
  -- (".../projects/g0lft-site/") cannot be mistaken for one of ours
  local root = (quarto.project.directory or ""):gsub("\\", "/")
  if root ~= "" and input:sub(1, #root) == root then
    input = input:sub(#root + 1)
  end
  if input:sub(1, 1) ~= "/" then
    input = "/" .. input
  end
  local kind = nil
  for dir, label in pairs(kinds) do
    if input:sub(1, #dir + 2) == "/" .. dir .. "/" then
      kind = label
    end
  end
  if not kind then
    return nil
  end

  local meta = doc.meta
  local title = meta.title and squash(pandoc.utils.stringify(meta.title)) or nil

  -- the line above the heading: type, then date
  local line = kind
  if meta.date then
    line = line .. " \u{00B7} " .. long_date(pandoc.utils.stringify(meta.date))
  elseif meta.status then
    line = line .. " \u{00B7} " .. squash(pandoc.utils.stringify(meta.status))
  end
  local meta_div = pandoc.Div({ pandoc.Para({ pandoc.Str(line) }) }, pandoc.Attr("", { "post-meta" }))

  -- the standfirst below it
  local standfirst = nil
  if meta.description then
    local text = squash(pandoc.utils.stringify(meta.description))
    if text ~= "" then
      standfirst = pandoc.Div({ pandoc.Para({ pandoc.Str(text) }) }, pandoc.Attr("", { "standfirst" }))
    end
  end

  -- find the body heading that repeats the title
  local at = nil
  for i, block in ipairs(doc.blocks) do
    if block.t == "Header" and block.level == 1 and title
        and squash(pandoc.utils.stringify(block.content)) == title then
      at = i
      break
    end
  end

  -- an older post may open with a heading of its own that holds the title
  -- ("2025 - A Year of Listening:"); treat that as its heading
  if not at and title and #doc.blocks > 0 and doc.blocks[1].t == "Header" then
    local first = squash(pandoc.utils.stringify(doc.blocks[1].content)):lower()
    if first:find(title:lower(), 1, true) then
      at = 1
    end
  end

  -- and it may already print its description as the next heading
  if at and standfirst and doc.blocks[at + 1] and doc.blocks[at + 1].t == "Header" then
    local nxt = squash(pandoc.utils.stringify(doc.blocks[at + 1].content))
    if nxt == squash(pandoc.utils.stringify(meta.description)) then
      standfirst = nil
    end
  end

  local out = pandoc.List({})
  if at then
    for i, block in ipairs(doc.blocks) do
      if i == at then
        out:insert(meta_div)
        out:insert(block)
        if standfirst then out:insert(standfirst) end
      else
        out:insert(block)
      end
    end
  else
    out:insert(meta_div)
    if title then
      out:insert(pandoc.Header(1, { pandoc.Str(title) }, pandoc.Attr("", { "unnumbered", "unlisted" })))
    end
    if standfirst then out:insert(standfirst) end
    out:extend(doc.blocks)
  end

  doc.blocks = out
  return doc
end
