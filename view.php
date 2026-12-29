<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <https://www.gnu.org/licenses/>.

/**
 * QuickNote Notes Center page.
 *
 * @package     local_quicknote
 * @copyright   2026 Matheus Mathias
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

require_once('../../config.php');

// Require login and set context.
require_login();
if (isguestuser()) {
    throw new \require_login_exception('Guests cannot use QuickNote');
}
$context = context_system::instance();
require_capability('local/quicknote:use', $context);

// Get optional parameters.
$coursefilter = optional_param('coursefilter', 0, PARAM_INT);
$searchterm = optional_param('searchterm', '', PARAM_TEXT);
$export = optional_param('export', '', PARAM_ALPHA);
if ($export === 'pdf' || $export === 'md') {
    require_sesskey();
}
$noteids = optional_param_array('noteids', [], PARAM_INT);
$page = optional_param('page', 0, PARAM_INT);
$perpage = get_config('local_quicknote', 'perpage');
if ($perpage === false) {
    $perpage = 12;
}
$perpage = (int)$perpage;

// Set up page.
$url = new moodle_url('/local/quicknote/view.php');
if ($coursefilter) {
    $url->param('coursefilter', $coursefilter);
}
if ($searchterm !== '') {
    $url->param('searchterm', $searchterm);
}

$PAGE->set_url($url);
$PAGE->set_context($context);
$PAGE->set_title(get_string('notescenter', 'local_quicknote'));
$PAGE->set_heading(get_string('notescenter', 'local_quicknote'));
$PAGE->set_pagelayout('standard');

// Get only courses where the user has notes.
$sqlcourses = "SELECT DISTINCT c.id, c.fullname
               FROM {course} c
               JOIN {local_quicknote_notes} qn ON qn.courseid = c.id
               WHERE qn.userid = :userid
               ORDER BY c.fullname ASC";
$usercourses = $DB->get_records_sql($sqlcourses, ['userid' => $USER->id]);

$courses = [];
if ($usercourses) {
    foreach ($usercourses as $c) {
        if ($c->id == SITEID) {
            $coursename = get_string('general_notes', 'local_quicknote');
        } else {
            $coursename = format_string($c->fullname, true, [
                'context' => context_course::instance($c->id),
                'escape' => false,
            ]);
        }

        $courses[] = [
            'id' => $c->id,
            'fullname' => $coursename,
            'selected' => ($c->id == $coursefilter),
        ];
    }
}

// Check if user has notes to show the search bar.
$countsql = "SELECT COUNT('x') FROM {local_quicknote_notes} WHERE userid = :userid";
$countparams = ['userid' => $USER->id];
if ($coursefilter > 0) {
    $countsql .= " AND courseid = :courseid";
    $countparams['courseid'] = $coursefilter;
}
$hasnotestosearch = $DB->count_records_sql($countsql, $countparams) > 0;

// Build SQL query for notes.
$sqlfrom = "FROM {local_quicknote_notes} qn
        JOIN {course} c ON c.id = qn.courseid
        WHERE qn.userid = :userid";
$params = ['userid' => $USER->id];

if ($coursefilter > 0) {
    $sqlfrom .= " AND qn.courseid = :courseid";
    $params['courseid'] = $coursefilter;
}

if ($searchterm !== '') {
    $contentlike = $DB->sql_like('qn.content', ':searchcontent', false, false);
    $quotelike = $DB->sql_like('qn.quote', ':searchquote', false, false);
    $titlelike = $DB->sql_like('qn.pagetitle', ':searchtitle', false, false);
    $sqlfrom .= " AND ({$contentlike} OR {$quotelike} OR {$titlelike})";

    $params['searchcontent'] = '%' . $DB->sql_like_escape($searchterm) . '%';
    $params['searchquote'] = '%' . $DB->sql_like_escape($searchterm) . '%';
    $params['searchtitle'] = '%' . $DB->sql_like_escape($searchterm) . '%';
}

if (!empty($noteids)) {
    [$insql, $inparams] = $DB->get_in_or_equal($noteids, SQL_PARAMS_NAMED, 'nid');
    $sqlfrom .= " AND qn.id $insql";
    $params = array_merge($params, $inparams);
}

$sqlselect = "SELECT qn.id, qn.content, qn.url, qn.pagehash, qn.pagetitle, qn.quote, qn.quoteurl, qn.timemodified,
               c.fullname as coursefullname, c.id as courseid
        " . $sqlfrom;

// If export, group by course so exporter headings are not repeated and process with a recordset.
if ($export === 'pdf' || $export === 'md') {
    $exportsql = $sqlselect . " ORDER BY c.fullname ASC, qn.courseid ASC, qn.timemodified DESC";
    $rs = $DB->get_recordset_sql($exportsql, $params);

    if ($export === 'pdf') {
        \core_php_time_limit::raise();
        $pdfcontent = \local_quicknote\output\exporter::export_to_pdf($rs);
        header('Content-Type: application/pdf');
        header('Content-Disposition: attachment; filename="my_quicknotes.pdf"');
        echo $pdfcontent;
        die();
    }

    if ($export === 'md') {
        $mdcontent = \local_quicknote\output\exporter::export_to_md($rs);
        header('Content-Type: text/markdown; charset=utf-8');
        header('Content-Disposition: attachment; filename="my_quicknotes.md"');
        echo $mdcontent;
        die();
    }
}

$sqlcount = "SELECT COUNT(qn.id) " . $sqlfrom;
$totalcount = $DB->count_records_sql($sqlcount, $params);

$sql = $sqlselect . " ORDER BY qn.timemodified DESC";

// Execute query for web view.
if ($perpage === 0) {
    $noterecords = $DB->get_records_sql($sql, $params);
} else {
    $noterecords = $DB->get_records_sql($sql, $params, $page * $perpage, $perpage);
}

$noteids = [];
foreach ($noterecords as $record) {
    if (empty(trim($record->content)) && empty(trim($record->quote))) {
        continue;
    }
    $noteids[] = (int) $record->id;
}
$screenshotsbynote = \local_quicknote\local\screenshot_manager::get_for_notes($noteids);

$notes = [];
foreach ($noterecords as $record) {
    // Only format notes with content or quote.
    if (empty(trim($record->content)) && empty(trim($record->quote))) {
        continue;
    }

    $notecontext = ($record->courseid == SITEID) ?
        $context :
        context_course::instance($record->courseid);

    $coursefullname = ($record->courseid == SITEID) ?
        get_string('general_notes', 'local_quicknote') :
        format_string($record->coursefullname, true, ['context' => $notecontext, 'escape' => false]);

    $pagetitle = !empty($record->pagetitle) ?
        format_string($record->pagetitle, true, ['context' => $notecontext, 'escape' => false]) :
        null;

    // Prepare variables for the template. Mustache escapes standard tags {{ }} automatically.
    $notes[] = [
        'id' => $record->id,
        'coursefullname' => $coursefullname,
        'pagetitle' => $pagetitle,
        'content' => $record->content,
        'timeupdated' => userdate($record->timemodified, get_string('strftimedatetimeshort', 'langconfig')),
        'url' => \local_quicknote\util::clean_url($record->url, true, true),
        'quote' => !empty($record->quote) ? $record->quote : null,
        'quoteurl' => \local_quicknote\util::clean_url($record->quoteurl, true, false),
        'screenshots' => $screenshotsbynote[(int) $record->id] ?? [],
    ];
}

if ($perpage > 0) {
    $pagingbar = new paging_bar($totalcount, $page, $perpage, $url);
    $pagingbarhtml = $OUTPUT->render($pagingbar);
} else {
    $pagingbarhtml = '';
}

// Prepare export URLs.
$exportmdurl = (new moodle_url($url, ['export' => 'md', 'sesskey' => sesskey()]))->out(false);
$exportpdfurl = (new moodle_url($url, ['export' => 'pdf', 'sesskey' => sesskey()]))->out(false);

// Prepare template context.
$templatecontext = [
    'pagingbar' => $pagingbarhtml,
    'filterbycourse' => get_string('filterbycourse', 'local_quicknote'),
    'allcourses' => get_string('allcourses', 'local_quicknote'),
    'nonotesfound' => get_string('note:empty', 'local_quicknote'),
    'noresultstext' => get_string('search:noresultstext', 'local_quicknote'),
    'searchnotes' => get_string('search:placeholder', 'local_quicknote'),
    'search' => get_string('search'),
    'exportpdf' => get_string('exportpdf', 'local_quicknote'),
    'exportmd' => get_string('exportmd', 'local_quicknote'),
    'exportmdurl' => $exportmdurl,
    'exportpdfurl' => $exportpdfurl,
    'hasnotestosearch' => $hasnotestosearch,
    'hasnotes' => !empty($notes),
    'coursefilter' => $coursefilter,
    'searchterm' => $searchterm,
    'courses' => $courses,
    'notes' => $notes,
];

// Output page.
echo $OUTPUT->header();
echo $OUTPUT->render_from_template('local_quicknote/view', $templatecontext);
echo $OUTPUT->footer();
