<?php

namespace App\Http\Controllers;

use App\Models\SuggestedTopic;
use App\Models\ThesisTopicRegistration;
use App\Services\ActivityLogger;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ThesisTopicRegistrationController extends Controller
{
    use ApiResponse;
    public function index(Request $request): JsonResponse
    {
        $query = ThesisTopicRegistration::query();

        if ($request->filled('remark')) {
            $query->where('remark', $request->input('remark'));
        }

        $registrations = $query->orderByDesc('thesis_topic_registration_id')->paginate($request->integer('per_page', 15));

        return $this->success($registrations);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'thesis_topic' => ['required', 'string', 'max:300', 'unique:thesis_topics_registration,thesis_topic'],
            'remark'       => ['sometimes', 'in:approved,not_approved'],
        ]);

        // Check if this topic is already in suggested_topics
        $existingSuggestion = SuggestedTopic::where('topic_name', $data['thesis_topic'])->first();
        if ($existingSuggestion) {
            return $this->error('errors.topicAlreadySuggested', [], 422);
        }

        $registration = ThesisTopicRegistration::create($data);

        ActivityLogger::log($request->user(), 'thesis-topic.create', "thesis_topic:{$registration->thesis_topic_registration_id}", 'Registered thesis topic');

        return $this->success($registration, 'Thesis topic registration created', 201);
    }

    public function show(Request $request, ThesisTopicRegistration $thesisTopicRegistration): JsonResponse
    {
        return $this->success($thesisTopicRegistration);
    }

    public function update(Request $request, ThesisTopicRegistration $thesisTopicRegistration): JsonResponse
    {
        $data = $request->validate([
            'thesis_topic' => ['sometimes', 'string', 'max:300', 'unique:thesis_topics_registration,thesis_topic,' . $thesisTopicRegistration->thesis_topic_registration_id . ',thesis_topic_registration_id'],
            'remark'       => ['sometimes', 'in:approved,not_approved'],
        ]);

        $thesisTopicRegistration->update($data);

        ActivityLogger::log($request->user(), 'thesis-topic.update', "thesis_topic:{$thesisTopicRegistration->thesis_topic_registration_id}", 'Updated thesis topic registration');

        return $this->success($thesisTopicRegistration, 'Thesis topic registration updated');
    }

    public function destroy(ThesisTopicRegistration $thesisTopicRegistration): JsonResponse
    {
        ActivityLogger::log($request->user(), 'thesis-topic.delete', "thesis_topic:{$thesisTopicRegistration->thesis_topic_registration_id}", 'Deleted thesis topic registration');

        $thesisTopicRegistration->delete();

        return $this->success([], 'Thesis topic registration deleted');
    }
}
